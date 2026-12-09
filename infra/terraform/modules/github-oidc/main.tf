# GitHub Actions → AWS without stored keys. GitHub issues a short-lived OIDC token per job; AWS STS trades it for
# temporary credentials of ONE role, and only if the token's claims match the trust policy below.
#   trust policy      = WHO may assume the role (this repo, this GitHub environment, audience sts.amazonaws.com)
#   permission policy = WHAT the role may do once assumed (passed in by the caller, least privilege)
variable "name" { type = string }
variable "tags" { type = map(string) }
variable "repository" { type = string } # "owner/repo"
variable "subjects" {
  description = "Allowed token subjects, e.g. [\"environment:production-backend\"] or [\"ref:refs/heads/main\"]"
  type        = list(string)
}
variable "policy_json" { type = string }
variable "provider_arn" {
  description = "Existing GitHub OIDC provider ARN (one per account)"
  type        = string
}
variable "max_session_seconds" {
  type    = number
  default = 3600
}

data "aws_iam_policy_document" "trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [var.provider_arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    # Exact match on repo + environment/branch: a fork, another repo, or a feature branch cannot assume this role.
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = [for s in var.subjects : "repo:${var.repository}:${s}"]
    }
  }
}

resource "aws_iam_role" "this" {
  name                 = var.name
  assume_role_policy   = data.aws_iam_policy_document.trust.json
  max_session_duration = var.max_session_seconds
  tags                 = var.tags
}

resource "aws_iam_role_policy" "this" {
  name   = "${var.name}-permissions"
  role   = aws_iam_role.this.id
  policy = var.policy_json
}

output "role_arn" { value = aws_iam_role.this.arn }
