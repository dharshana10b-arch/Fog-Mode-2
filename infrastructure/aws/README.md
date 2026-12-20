# Fog Mode — AWS Serverless Deployment (SAM)

This deploys:
- **AWS Lambda** (`python3.12`, 1024 MB, 30 s) running FastAPI via **Mangum** (`app.lambda_handler.handler`)
- **Lambda Function URL** with CORS controlled by `AllowedOrigins`
- **Amazon DynamoDB** table `fogmode-journeys` (`PAY_PER_REQUEST`, PK `passengerId`, SK `journeyId`)
- **Amazon Cognito** User Pool (`fogmode-users`, email sign-in, auto-verify, min password 8) + secretless web `UserPoolClient` (`UserPoolId` and `ClientId` outputs)
- Least-privilege IAM policy scoped solely to the `fogmode-journeys` table ARN

> Do **not** deploy with secrets committed to Git. All commands below are PowerShell.

## Prerequisites
- AWS CLI configured (`aws configure`)
- AWS SAM CLI installed (`sam --version`)
- Python 3.12 (for plain `sam build` without Docker)

## 1. Bundle `data/` and build (no Docker)

Because `data/` lives at the repository root, copy its runtime files into `backend/data` before `sam build`, **excluding** the raw `railways_src/` source folder (~99 MB). Only the compact `rail_index.json.gz` (4.01 MB) and demo JSON files are needed (4.10 MB total, well under Lambda's 50 MB direct-upload limit):

```powershell
Set-Location C:\Users\dhars\OneDrive\Documents\Fog-Mode-2
New-Item -ItemType Directory -Force -Path .\backend\data | Out-Null
Get-ChildItem .\data -Exclude railways_src | Copy-Item -Destination .\backend\data -Recurse -Force
sam build --template-file .\infrastructure\aws\template.yaml
```

*(Note: `backend/data/` is already in `.gitignore` so bundled copies are not committed. Lambda stays at `1024 MB` memory: cold-loading `rail_index.json.gz` uses ~138 MB current / ~151 MB peak Python RAM in ~2.1 s.)*

## 2. Deploy (guided, region `ap-south-1`, stack `fogmode`)

```powershell
sam deploy --guided --stack-name fogmode --region ap-south-1 --capabilities CAPABILITY_IAM
```

Accept defaults or pass your deployed frontend origin(s) for `AllowedOrigins` and `CorsOriginsString`.

## 3. Find the deployed Function URL and Cognito IDs

```powershell
aws cloudformation describe-stacks `
  --stack-name fogmode `
  --region ap-south-1 `
  --query "Stacks[0].Outputs" `
  --output table
```

Copy `FunctionUrl` (no trailing slash) into `VITE_FOGMODE_API_BASE_URL`, `UserPoolId` into `VITE_COGNITO_USER_POOL_ID`, and `ClientId` into `VITE_COGNITO_CLIENT_ID`.

Verify health:

```powershell
$url = (aws cloudformation describe-stacks --stack-name fogmode --region ap-south-1 --query "Stacks[0].Outputs[?OutputKey=='FunctionUrl'].OutputValue" --output text).TrimEnd('/')
Invoke-RestMethod "$url/health"
```

## 4. Update CORS after frontend deployment

```powershell
sam deploy `
  --stack-name fogmode `
  --region ap-south-1 `
  --capabilities CAPABILITY_IAM `
  --parameter-overrides `
    AllowedOrigins="https://your-frontend.example.com" `
    CorsOriginsString="https://your-frontend.example.com"
```

Set `VITE_FOGMODE_API_BASE_URL` in your frontend hosting environment to the Function URL (no trailing slash).

## 5. Delete the stack (cleanup)

```powershell
sam delete --stack-name fogmode --region ap-south-1
```
