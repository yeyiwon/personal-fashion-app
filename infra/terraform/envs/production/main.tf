# BELLO production (cloud-assisted, serverless). No VPC, no NAT, no always-on servers.
# NOT APPLIED. `terraform apply` needs the owner's explicit approval (it creates billable resources).
terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }
  # Remote state, values in backend.hcl (partial configuration, so no account id is committed):
  #   terraform init -backend-config=backend.hcl
  # CI validates with `terraform init -backend=false` and never touches state.
  backend "s3" {}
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
variable "app_origins" {
  type    = list(string)
  default = ["https://personal-fashion-app.vercel.app"]
}
variable "lambda_zip" {
  type    = string
  default = "../../../../dist-lambda/sync.zip"
}
variable "monthly_budget_usd" {
  type    = number
  default = 5
}

locals {
  name = "bello-prod"
  tags = { project = "bello", env = "production", owner = "yeyiwon", managed_by = "terraform", cost_center = "bello" }
}

data "aws_caller_identity" "me" {}

module "data" {
  source = "../../modules/data"
  name   = "${local.name}-sync"
  tags   = local.tags
}

module "storage" {
  source          = "../../modules/storage"
  name            = "${local.name}-media-${data.aws_caller_identity.me.account_id}"
  tags            = local.tags
  allowed_origins = var.app_origins
}

module "auth" {
  source        = "../../modules/auth"
  name          = local.name
  tags          = local.tags
  callback_urls = var.app_origins
}

module "api" {
  source          = "../../modules/api"
  name            = local.name
  tags            = local.tags
  table_arn       = module.data.table_arn
  table_name      = module.data.table_name
  bucket_arn      = module.storage.bucket_arn
  issuer          = module.auth.issuer
  audience        = [module.auth.client_id]
  allowed_origins = var.app_origins
  lambda_zip      = var.lambda_zip
}

module "observability" {
  source        = "../../modules/observability"
  name          = local.name
  tags          = local.tags
  function_name = module.api.function_name
  alert_email   = var.alert_email
}

module "budget" {
  source      = "../../modules/budget"
  name        = "${local.name}-monthly"
  limit_usd   = var.monthly_budget_usd
  alert_email = var.alert_email
}

output "api_endpoint" { value = module.api.endpoint }
output "user_pool_id" { value = module.auth.user_pool_id }
output "client_id" { value = module.auth.client_id }
