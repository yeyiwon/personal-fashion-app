# BELLO bootstrap: the few things every other environment depends on. Applied once, by hand, with an admin session.
#   1. Terraform state bucket (versioned, encrypted, private, TLS-only). Locking uses S3 lock files (use_lockfile),
#      so no DynamoDB table is needed.
#   2. GitHub OIDC provider + two roles: read-only `plan` and a narrow `deploy` (ECR push only).
# Its own state stays LOCAL (it creates the bucket the others use); keep terraform.tfstate out of git.
# NOT APPLIED. Creating these needs the owner's approval. Cost: S3 storage of a few KB (≈ $0), IAM is free.
terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = local.tags
  }
}

variable "region" {
  type    = string
  default = "ap-northeast-2"
}
variable "alert_email" { type = string }
variable "account_budget_usd" {
  description = "Whole-account monthly ceiling; production and lab keep their own budgets underneath"
  type        = number
  default     = 15
}
variable "repository" {
  type    = string
  default = "yeyiwon/personal-fashion-app"
}

data "aws_caller_identity" "me" {}

locals {
  tags   = { project = "bello", env = "shared", owner = "yeyiwon", managed_by = "terraform", cost_center = "bello-shared" }
  bucket = "bello-tfstate-${data.aws_caller_identity.me.account_id}"
}

module "budget" {
  source      = "../../modules/budget"
  name        = "bello-account-monthly"
  limit_usd   = var.account_budget_usd
  alert_email = var.alert_email
}

# ── state bucket
resource "aws_s3_bucket" "state" {
  bucket = local.bucket
  lifecycle {
    prevent_destroy = true # losing state means Terraform forgets what it manages
  }
}
resource "aws_s3_bucket_versioning" "state" {
  bucket = aws_s3_bucket.state.id
  versioning_configuration {
    status = "Enabled" # every state write is recoverable
  }
}
resource "aws_s3_bucket_server_side_encryption_configuration" "state" {
  bucket = aws_s3_bucket.state.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}
resource "aws_s3_bucket_public_access_block" "state" {
  bucket                  = aws_s3_bucket.state.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
resource "aws_s3_bucket_ownership_controls" "state" {
  bucket = aws_s3_bucket.state.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}
resource "aws_s3_bucket_lifecycle_configuration" "state" {
  bucket = aws_s3_bucket.state.id
  rule {
    id     = "old-versions"
    status = "Enabled"
    filter {}
    noncurrent_version_expiration {
      noncurrent_days = 90
    }
  }
}
data "aws_iam_policy_document" "state_tls" {
  statement {
    sid       = "DenyInsecureTransport"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.state.arn, "${aws_s3_bucket.state.arn}/*"]
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}
resource "aws_s3_bucket_policy" "state" {
  bucket = aws_s3_bucket.state.id
  policy = data.aws_iam_policy_document.state_tls.json
}

# ── GitHub OIDC
resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
  # AWS validates GitHub's certificate through its own trust store; a thumbprint is still a required field.
  thumbprint_list = ["6938fd4d98bab03faadb97b34396831e3780aea1"]
  tags            = local.tags
}

# plan: read everything Terraform needs to diff, read/write only the lock file, change nothing else.
data "aws_iam_policy_document" "plan" {
  statement {
    sid       = "ReadOnlyForPlan"
    actions   = ["ec2:Describe*", "iam:Get*", "iam:List*", "s3:GetBucket*", "s3:GetEncryptionConfiguration", "s3:GetLifecycleConfiguration", "s3:ListBucket", "dynamodb:Describe*", "dynamodb:ListTagsOfResource", "lambda:Get*", "lambda:List*", "apigateway:GET", "cognito-idp:Describe*", "cognito-idp:GetUserPoolMfaConfig", "logs:Describe*", "logs:ListTagsForResource", "cloudwatch:Describe*", "cloudwatch:ListTagsForResource", "sns:Get*", "sns:ListTagsForResource", "budgets:View*", "budgets:ListTagsForResource", "ecr:Describe*", "ecr:GetLifecyclePolicy", "ecr:ListTagsForResource", "ssm:GetParameter*", "sts:GetCallerIdentity"]
    resources = ["*"]
  }
  statement {
    sid       = "StateRead"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.state.arn}/bello/*"]
  }
  statement {
    sid       = "StateLockOnly"
    actions   = ["s3:PutObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.state.arn}/bello/*.tflock"]
  }
}
module "plan_role" {
  source       = "../../modules/github-oidc"
  name         = "bello-github-plan"
  tags         = local.tags
  repository   = var.repository
  provider_arn = aws_iam_openid_connect_provider.github.arn
  subjects     = ["environment:aws-plan"]
  policy_json  = data.aws_iam_policy_document.plan.json
}

# deploy: push images to the BELLO runtime repository. Nothing else.
data "aws_iam_policy_document" "deploy" {
  statement {
    sid       = "EcrLogin"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }
  statement {
    sid       = "PushRuntimeImages"
    actions   = ["ecr:BatchCheckLayerAvailability", "ecr:InitiateLayerUpload", "ecr:UploadLayerPart", "ecr:CompleteLayerUpload", "ecr:PutImage", "ecr:BatchGetImage", "ecr:DescribeImages", "ecr:DescribeImageScanFindings"]
    resources = ["arn:aws:ecr:${var.region}:${data.aws_caller_identity.me.account_id}:repository/bello-*"]
  }
}
module "deploy_role" {
  source       = "../../modules/github-oidc"
  name         = "bello-github-deploy"
  tags         = local.tags
  repository   = var.repository
  provider_arn = aws_iam_openid_connect_provider.github.arn
  subjects     = ["environment:production-backend"]
  policy_json  = data.aws_iam_policy_document.deploy.json
}

output "state_bucket" { value = aws_s3_bucket.state.bucket }
output "plan_role_arn" { value = module.plan_role.role_arn }
output "deploy_role_arn" { value = module.deploy_role.role_arn }
