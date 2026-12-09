# Sync records: one on-demand table, every item under pk = USER#<sub> (see infra/lambda/sync/dynamoStore.ts).
variable "name" { type = string }
variable "tags" { type = map(string) }
variable "point_in_time_recovery" {
  type    = bool
  default = true
}

resource "aws_dynamodb_table" "sync" {
  name         = var.name
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pk"
  range_key    = "sk"

  attribute {
    name = "pk"
    type = "S"
  }
  attribute {
    name = "sk"
    type = "S"
  }

  ttl {
    attribute_name = "expiresAt" # conflict copies expire after 90 days
    enabled        = true
  }

  point_in_time_recovery {
    enabled = var.point_in_time_recovery
  }

  server_side_encryption {
    enabled = true # AWS-managed key; a customer key costs extra per month and is not needed for one person
  }

  deletion_protection_enabled = true
  tags                        = var.tags
}

output "table_name" { value = aws_dynamodb_table.sync.name }
output "table_arn" { value = aws_dynamodb_table.sync.arn }
