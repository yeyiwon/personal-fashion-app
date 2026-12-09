# Engineering Lab network (learning only; separate from production, ideally in a separate AWS account).
#   10.20.0.0/16 VPC
#   ├─ 10.20.0.0/24  public  (route 0.0.0.0/0 → Internet Gateway)   reverse proxy host
#   └─ 10.20.10.0/24 private (no route to the internet)            model / app hosts, reach S3 via gateway endpoint
# No NAT Gateway by default (it bills per hour even when idle). Turn `nat_instance` practice on only during a session.
variable "name" { type = string }
variable "tags" { type = map(string) }
variable "cidr" {
  type    = string
  default = "10.20.0.0/16"
}
variable "az" { type = string }
variable "admin_cidr" {
  type        = string
  description = "Your own public IP as /32 for HTTPS testing; SSH is never opened (Session Manager instead)."
}

resource "aws_vpc" "lab" {
  cidr_block           = var.cidr
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = merge(var.tags, { Name = "${var.name}-vpc" })
}

resource "aws_internet_gateway" "igw" {
  vpc_id = aws_vpc.lab.id
  tags   = merge(var.tags, { Name = "${var.name}-igw" })
}

resource "aws_subnet" "public" {
  vpc_id                  = aws_vpc.lab.id
  cidr_block              = cidrsubnet(var.cidr, 8, 0)
  availability_zone       = var.az
  map_public_ip_on_launch = false # public IPs are opt-in per instance (each one is billed hourly)
  tags                    = merge(var.tags, { Name = "${var.name}-public" })
}

resource "aws_subnet" "private" {
  vpc_id            = aws_vpc.lab.id
  cidr_block        = cidrsubnet(var.cidr, 8, 10)
  availability_zone = var.az
  tags              = merge(var.tags, { Name = "${var.name}-private" })
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.lab.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.igw.id
  }
  tags = merge(var.tags, { Name = "${var.name}-public-rt" })
}

resource "aws_route_table" "private" {
  vpc_id = aws_vpc.lab.id
  tags   = merge(var.tags, { Name = "${var.name}-private-rt" }) # local route only
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

resource "aws_route_table_association" "private" {
  subnet_id      = aws_subnet.private.id
  route_table_id = aws_route_table.private.id
}

data "aws_region" "current" {}

# Gateway endpoint: private subnet reaches S3 without NAT and without hourly charge.
resource "aws_vpc_endpoint" "s3" {
  vpc_id            = aws_vpc.lab.id
  service_name      = "com.amazonaws.${data.aws_region.current.name}.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = [aws_route_table.private.id]
  tags              = merge(var.tags, { Name = "${var.name}-s3-endpoint" })
}

# Security groups are stateful (return traffic allowed automatically).
resource "aws_security_group" "proxy" {
  name        = "${var.name}-proxy"
  description = "HTTPS from the admin address only"
  vpc_id      = aws_vpc.lab.id
  ingress {
    description = "HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = [var.admin_cidr]
  }
  egress {
    description = "all outbound (package updates, Session Manager)"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
  tags = var.tags
}

resource "aws_security_group" "app" {
  name        = "${var.name}-app"
  description = "Only from the proxy security group"
  vpc_id      = aws_vpc.lab.id
  ingress {
    description     = "app port from proxy"
    from_port       = 8080
    to_port         = 8080
    protocol        = "tcp"
    security_groups = [aws_security_group.proxy.id]
  }
  egress {
    description = "inside the VPC only"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = [var.cidr]
  }
  tags = var.tags
}

# Network ACLs are stateless: return traffic needs the ephemeral port range explicitly. Practise on the private subnet.
resource "aws_network_acl" "private" {
  vpc_id     = aws_vpc.lab.id
  subnet_ids = [aws_subnet.private.id]
  ingress {
    rule_no    = 100
    action     = "allow"
    protocol   = "tcp"
    from_port  = 8080
    to_port    = 8080
    cidr_block = aws_subnet.public.cidr_block
  }
  ingress {
    rule_no    = 110
    action     = "allow"
    protocol   = "tcp"
    from_port  = 1024
    to_port    = 65535
    cidr_block = "0.0.0.0/0" # replies to the private host's own outbound calls (e.g. S3 via endpoint)
  }
  egress {
    rule_no    = 100
    action     = "allow"
    protocol   = "tcp"
    from_port  = 1024
    to_port    = 65535
    cidr_block = aws_subnet.public.cidr_block
  }
  egress {
    rule_no    = 110
    action     = "allow"
    protocol   = "tcp"
    from_port  = 443
    to_port    = 443
    cidr_block = "0.0.0.0/0"
  }
  tags = merge(var.tags, { Name = "${var.name}-private-nacl" })
}

output "vpc_id" { value = aws_vpc.lab.id }
output "public_subnet_id" { value = aws_subnet.public.id }
output "private_subnet_id" { value = aws_subnet.private.id }
output "proxy_sg_id" { value = aws_security_group.proxy.id }
output "app_sg_id" { value = aws_security_group.app.id }
