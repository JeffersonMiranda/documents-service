#!/usr/bin/env bash
set -euo pipefail

FUNCTION_NAME="${FUNCTION_NAME:-documents-service}"
API_NAME="${API_NAME:-documents-service}"
STAGE_NAME="${STAGE_NAME:-local}"
REGION="${AWS_DEFAULT_REGION:-us-east-1}"
ACCOUNT_ID="${AWS_ACCOUNT_ID:-000000000000}"

aws_cmd() {
	lstk aws "$@"
}

is_missing() {
	[[ -z "${1:-}" || "$1" == "None" || "$1" == "null" ]]
}

API_ID="$(aws_cmd apigateway get-rest-apis --query "items[?name=='${API_NAME}'].id | [0]" --output text)"
if is_missing "$API_ID"; then
	API_ID="$(aws_cmd apigateway create-rest-api --name "$API_NAME" --query id --output text)"
fi

ROOT_ID="$(aws_cmd apigateway get-resources \
	--rest-api-id "$API_ID" \
	--query "items[?path=='/'].id | [0]" \
	--output text)"

PROXY_ID="$(aws_cmd apigateway get-resources \
	--rest-api-id "$API_ID" \
	--query "items[?path=='/{proxy+}'].id | [0]" \
	--output text)"
if is_missing "$PROXY_ID"; then
	PROXY_ID="$(aws_cmd apigateway create-resource \
		--rest-api-id "$API_ID" \
		--parent-id "$ROOT_ID" \
		--path-part '{proxy+}' \
		--query id \
		--output text)"
fi

FUNCTION_ARN="arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:${FUNCTION_NAME}"
INTEGRATION_URI="arn:aws:apigateway:${REGION}:lambda:path/2015-03-31/functions/${FUNCTION_ARN}/invocations"

put_proxy() {
	local resource_id="$1"

	aws_cmd apigateway put-method \
		--rest-api-id "$API_ID" \
		--resource-id "$resource_id" \
		--http-method ANY \
		--authorization-type NONE \
		>/dev/null

	aws_cmd apigateway put-integration \
		--rest-api-id "$API_ID" \
		--resource-id "$resource_id" \
		--http-method ANY \
		--type AWS_PROXY \
		--integration-http-method POST \
		--uri "$INTEGRATION_URI" \
		>/dev/null
}

put_proxy "$PROXY_ID"
put_proxy "$ROOT_ID"

HAS_MULTIPART="$(aws_cmd apigateway get-rest-api \
	--rest-api-id "$API_ID" \
	--query "contains(binaryMediaTypes || \`[]\`, 'multipart/form-data')" \
	--output text)"
if [[ "$HAS_MULTIPART" != "True" && "$HAS_MULTIPART" != "true" ]]; then
	aws_cmd apigateway update-rest-api \
		--rest-api-id "$API_ID" \
		--patch-operations op=add,path=/binaryMediaTypes/multipart~1form-data \
		>/dev/null
fi

aws_cmd apigateway create-deployment \
	--rest-api-id "$API_ID" \
	--stage-name "$STAGE_NAME" \
	>/dev/null

aws_cmd lambda add-permission \
	--function-name "$FUNCTION_NAME" \
	--statement-id apigateway-wildcard \
	--action lambda:InvokeFunction \
	--principal apigateway.amazonaws.com \
	--source-arn "arn:aws:execute-api:${REGION}:${ACCOUNT_ID}:${API_ID}/*/*/*" \
	>/dev/null 2>&1 || true

printf 'https://%s.execute-api.localhost.localstack.cloud:4566/%s\n' "$API_ID" "$STAGE_NAME"
