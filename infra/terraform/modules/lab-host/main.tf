# One small Graviton host for Linux / Docker / reverse proxy practice. No SSH key, no port 22: shell access is through
# Systems Manager Session Manager (IAM-authenticated, logged). Stops itself after `max_hours` as a cost guard.
variable "name" { type = string }
variable "tags" { type = map(string) }
variable "subnet_id" { type = string }
variable "security_group_id" { type = string }
variable "public_ip" {
  type    = bool
  default = true
}
variable "instance_type" {
  type    = string
  default = "t4g.small"
}
variable "max_hours" {
  type    = number
  default = 4
}

data "aws_ssm_parameter" "al2023" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
}

data "aws_iam_policy_document" "assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "host" {
  name               = "${var.name}-host"
  assume_role_policy = data.aws_iam_policy_document.assume.json
  tags               = var.tags
}

resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.host.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_instance_profile" "host" {
  name = "${var.name}-host"
  role = aws_iam_role.host.name
}

resource "aws_instance" "host" {
  ami                         = data.aws_ssm_parameter.al2023.value
  instance_type               = var.instance_type
  subnet_id                   = var.subnet_id
  vpc_security_group_ids      = [var.security_group_id]
  associate_public_ip_address = var.public_ip
  iam_instance_profile        = aws_iam_instance_profile.host.name
  instance_initiated_shutdown_behavior = "stop"

  metadata_options {
    http_tokens = "required" # IMDSv2 only
  }

  root_block_device {
    volume_size = 16
    volume_type = "gp3"
    encrypted   = true
  }

  # cost guard: power off after max_hours (stop keeps the disk; `terraform destroy` removes everything)
  user_data = <<-EOT
    #!/bin/bash
    shutdown -h +${var.max_hours * 60}
    dnf install -y docker
    systemctl enable --now docker
  EOT

  tags = merge(var.tags, { Name = "${var.name}-host" })
}

output "instance_id" { value = aws_instance.host.id }
