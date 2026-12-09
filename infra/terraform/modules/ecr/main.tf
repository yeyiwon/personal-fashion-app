# One private image repository. Tags are immutable (a tag can never be pointed at different bytes), every push is
# scanned, and old untagged images expire so storage stays near zero. Deploys reference the image DIGEST.
variable "name" { type = string }
variable "tags" { type = map(string) }
variable "keep_tagged" {
  type    = number
  default = 10
}

resource "aws_ecr_repository" "this" {
  name                 = var.name
  image_tag_mutability = "IMMUTABLE"
  force_delete         = false
  image_scanning_configuration {
    scan_on_push = true
  }
  encryption_configuration {
    encryption_type = "AES256"
  }
  tags = var.tags
}

resource "aws_ecr_lifecycle_policy" "this" {
  repository = aws_ecr_repository.this.name
  policy = jsonencode({
    rules = [
      { rulePriority = 1, description = "expire untagged after 3 days",
        selection = { tagStatus = "untagged", countType = "sinceImagePushed", countUnit = "days", countNumber = 3 },
      action = { type = "expire" } },
      { rulePriority = 2, description = "keep the newest tagged images",
        selection = { tagStatus = "any", countType = "imageCountMoreThan", countNumber = var.keep_tagged },
      action = { type = "expire" } },
    ]
  })
}

output "repository_url" { value = aws_ecr_repository.this.repository_url }
output "repository_arn" { value = aws_ecr_repository.this.arn }
