data "aws_caller_identity" "current" {}

data "terraform_remote_state" "api" {
  // The api and frontend remote states have circular dependencies due to these data sources
  // On first deployment, one of these data sources will have to be commented out and dummy data used
  // in any resources that depend on it.
  count = can(regex("ephemeral", var.app_env)) ? 0 : 1

  backend = "s3"
  config = {
    bucket         = var.api_remote_state.bucket
    key            = var.api_remote_state.key
    dynamodb_table = var.api_remote_state.dynamodb_table
    region         = "ca-central-1"
  }
}

data "terraform_remote_state" "storage" {
  count = can(regex("ephemeral", var.app_env)) ? 0 : 1

  backend = "s3"
  config = {
    bucket         = var.storage_remote_state.bucket
    key            = var.storage_remote_state.key
    dynamodb_table = var.storage_remote_state.dynamodb_table
    region         = var.storage_remote_state.region
  }
}

locals {
  api_url = (
    can(regex("ephemeral", var.app_env))
    ? "https://example.com" # Placeholder for ephemeral environments
    : data.terraform_remote_state.api[0].outputs.apigw_url
  )

  # Allow both the CloudFront URL and the custom API domains, so switching the build URL
  # doesn't race this CSP. try() covers API state from before the output existed.
  api_custom_domain_urls = (
    can(regex("ephemeral", var.app_env))
    ? ""
    : join(" ", [
      for domain in try(data.terraform_remote_state.api[0].outputs.api_custom_domains, []) : "https://${domain}"
    ])
  )

  establishment_order_docs_s3_url = var.app == "admin" ? "https://rst-lza-establishment-order-docs-${var.app_env}.s3.ca-central-1.amazonaws.com" : ""

  storage_cloudfront_url = (
    can(regex("ephemeral", var.app_env))
    ? "" # Placeholder for ephemeral environments
    : data.terraform_remote_state.storage[0].outputs.cloudfront_url
  )
}

resource "aws_s3_bucket" "frontend" {
  bucket        = "${var.app_name}-${data.aws_caller_identity.current.account_id}-${var.aws_region}"
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "frontend_bucket_block" {
  bucket                  = aws_s3_bucket.frontend.id
  block_public_acls       = true
  block_public_policy     = true
  restrict_public_buckets = true
  ignore_public_acls      = true

}


# CloudFront distribution for the S3 bucket
resource "aws_cloudfront_origin_access_identity" "oai" {
  comment = "OAI for ${var.app_name} site."
}

resource "aws_s3_bucket_policy" "site_policy" {
  bucket = aws_s3_bucket.frontend.bucket

  policy = jsonencode({
    Version = "2012-10-17",
    Statement = [
      {
        Effect = "Allow",
        Principal = {
          "AWS" : "${aws_cloudfront_origin_access_identity.oai.iam_arn}"
        },
        Action   = "s3:GetObject",
        Resource = "arn:aws:s3:::${aws_s3_bucket.frontend.bucket}/*"
      }
    ]
  })
}

provider "aws" {
  alias  = "cloudfront_cert"
  region = "us-east-1" # ACM certificates for CloudFront must be in us-east-1
}

# Looks up the cert by its primary domain "*.sitesandtrailsbc.ca". This string is
# coupled to the cert's primary domain in both prod and the dev account multi-SAN cert
# (see infrastructure/dns-env/main.tf). If the cert is ever recreated with a different
# primary domain, update it here too.
data "aws_acm_certificate" "primary_cert" {
  provider    = aws.cloudfront_cert
  for_each    = length(var.custom_domains) > 0 ? { "primary_cert" = "*.sitesandtrailsbc.ca" } : {}
  domain      = each.value
  statuses    = ["ISSUED"]
  most_recent = true
}

resource "aws_cloudfront_distribution" "s3_distribution" {
  enabled             = true
  is_ipv6_enabled     = true
  comment             = "Distribution for ${var.app_name} site."
  default_root_object = "index.html"
  price_class         = "PriceClass_100"
  web_acl_id          = aws_wafv2_web_acl.waf_cloudfront.arn

  aliases = length(var.custom_domains) > 0 ? var.custom_domains : []
  viewer_certificate {
    acm_certificate_arn            = length(var.custom_domains) > 0 ? data.aws_acm_certificate.primary_cert["primary_cert"].arn : null
    ssl_support_method             = "sni-only"
    minimum_protocol_version       = "TLSv1.2_2021"
    cloudfront_default_certificate = length(var.custom_domains) == 0
  }

  origin {
    domain_name = aws_s3_bucket.frontend.bucket_regional_domain_name
    origin_id   = aws_s3_bucket.frontend.bucket

    s3_origin_config {
      origin_access_identity = aws_cloudfront_origin_access_identity.oai.cloudfront_access_identity_path
    }
  }

  custom_error_response {
    error_code         = 403
    response_code      = 200
    response_page_path = "/"
  }


  default_cache_behavior {
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    target_origin_id           = aws_s3_bucket.frontend.bucket
    response_headers_policy_id = aws_cloudfront_response_headers_policy.csp_policy.id
    compress                   = true

    forwarded_values {
      query_string = false

      cookies {
        forward = "none"
      }
    }

    dynamic "function_association" {
      # Iterate over the list of function ARNs when in prod; otherwise empty
      for_each = var.app_env == "prod" ? toset(aws_cloudfront_function.beta_to_sites_and_trails[*].arn) : []
      content {
        event_type  = "viewer-request"
        function_arn = function_association.value
      }
    }

    viewer_protocol_policy = "redirect-to-https"
    min_ttl                = 0
    default_ttl            = 3600
    max_ttl                = 86400
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  tags = {
    Name = "${var.app_name}-distribution"
  }
}


resource "aws_cloudfront_response_headers_policy" "csp_policy" {
  name = "${var.app_name}-csp-policy"

  security_headers_config {
    content_security_policy {
      override = true
      content_security_policy = join("; ", [
        "default-src 'self'",
        "script-src 'self' 'wasm-unsafe-eval' https://js.arcgis.com https://www2.gov.bc.ca ${var.csp_urls.matomo_src} ${var.csp_urls.script_src}",
        "style-src 'self' 'unsafe-inline' https://js.arcgis.com https://fonts.googleapis.com https://use.fontawesome.com https://cdn.jsdelivr.net ${var.csp_urls.style_src}",
        "style-src-elem 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
        "style-src-attr 'self' 'unsafe-inline'",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' blob: data: https://fonts.googleapis.com https://*.arcgis.com https://www.w3.org https://services.arcgisonline.com https://staff.${var.app_env}.sitesandtrailsbc.ca ${local.storage_cloudfront_url} ${var.csp_urls.matomo_src}",
        "connect-src 'self' ${local.api_url} ${local.api_custom_domain_urls} ${local.establishment_order_docs_s3_url} ${local.storage_cloudfront_url} https://staff.${var.app_env}.sitesandtrailsbc.ca https://*.s3.ca-central-1.amazonaws.com https://${var.app_env}.loginproxy.gov.bc.ca https://loginproxy.gov.bc.ca https://services6.arcgis.com https://www.arcgis.com https://services.arcgis.com https://tiles.arcgis.com https://maps.arcgis.com https://basemaps.arcgis.com ${var.csp_urls.connect_src} ${var.csp_urls.matomo_src}",
        "media-src 'self'",
        "frame-src 'self' https://staff.${var.app_env}.sitesandtrailsbc.ca https://${var.app_env}.loginproxy.gov.bc.ca https://loginproxy.gov.bc.ca",
        "worker-src 'self' blob: https://js.arcgis.com",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'"
      ])
    }

    content_type_options {
      override = true
    }

    frame_options {
      override     = true
      frame_option = "SAMEORIGIN"
    }

    referrer_policy {
      override        = true
      referrer_policy = "same-origin"
    }

    strict_transport_security {
      override                   = true
      access_control_max_age_sec = 31536000
      include_subdomains         = true
      preload                    = false
    }
  }

  custom_headers_config {
    items {
      header   = "Permissions-Policy"
      override = true
      value    = "camera=(), microphone=(), geolocation=(self), fullscreen=(self), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()"
    }
  }
}

resource "terraform_data" "invalidate_cloudfront_cache" {
  triggers_replace = [
    jsonencode(aws_cloudfront_response_headers_policy.csp_policy.security_headers_config)
  ]

  provisioner "local-exec" {
    interpreter = ["bash", "-c"]
    command     = <<-EOF
      set -euo pipefail
      echo "Creating CloudFront invalidation for ${aws_cloudfront_distribution.s3_distribution.id}..."
      aws cloudfront create-invalidation \
        --distribution-id "${aws_cloudfront_distribution.s3_distribution.id}" \
        --paths "/*"
    EOF
  }

  depends_on = [
    aws_cloudfront_distribution.s3_distribution,
    aws_cloudfront_response_headers_policy.csp_policy
  ]
}
