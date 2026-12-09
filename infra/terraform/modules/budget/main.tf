# A budget ALERTS; it does not stop spending. Data arrives up to ~3 times a day, so a runaway resource can run for
# hours before an alert. Real limits are design limits: reserved concurrency, API throttling, no NAT, lab teardown.
variable "name" { type = string }
variable "limit_usd" { type = number }
variable "alert_email" { type = string }
variable "tag_filter" {
  type    = string
  default = ""
}

resource "aws_budgets_budget" "monthly" {
  name         = var.name
  budget_type  = "COST"
  limit_amount = tostring(var.limit_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  dynamic "cost_filter" {
    for_each = var.tag_filter == "" ? [] : [var.tag_filter]
    content {
      name   = "TagKeyValue"
      values = [cost_filter.value]
    }
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 50
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.alert_email]
  }
}
