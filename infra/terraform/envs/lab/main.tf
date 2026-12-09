# BELLO Engineering Lab. Learning environment, isolated from production: separate state, separate tags, ideally a
# separate AWS account (AWS Organizations) so a lab mistake can never touch production data or IAM.
# Lifecycle: `terraform apply` at the start of a session → practise → `terraform destroy` at the end. NOT APPLIED.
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
variable "az" {
  type    = string
  default = "ap-northeast-2a"
}
variable "admin_cidr" { type = string }
variable "alert_email" { type = string }
variable "session_hours" {
  type    = number
  default = 4
}

locals {
  name = "bello-lab"
  tags = { project = "bello", env = "lab", owner = "yeyiwon", managed_by = "terraform", cost_center = "bello-lab", teardown = "after-session" }
}

module "network" {
  source     = "../../modules/lab-network"
  name       = local.name
  tags       = local.tags
  az         = var.az
  admin_cidr = var.admin_cidr
}

module "proxy" {
  source            = "../../modules/lab-host"
  name              = "${local.name}-proxy"
  tags              = local.tags
  subnet_id         = module.network.public_subnet_id
  security_group_id = module.network.proxy_sg_id
  max_hours         = var.session_hours
}

module "budget" {
  source      = "../../modules/budget"
  name        = "${local.name}-monthly"
  limit_usd   = 10
  alert_email = var.alert_email
  tag_filter  = "user:env$lab"
}

output "vpc_id" { value = module.network.vpc_id }
output "proxy_instance" { value = module.proxy.instance_id }

# Container registry for the runtime image (see .github/workflows/container-deploy.yml). Storage only: a few
# hundred MB at most with the lifecycle policy, about $0.10/GB-month.
module "registry" {
  source = "../../modules/ecr"
  name   = "bello-runtime"
  tags   = local.tags
}
output "registry_url" { value = module.registry.repository_url }
