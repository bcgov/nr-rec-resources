terraform {
  required_providers {
    postgresql = {
      source  = "cyrilgdn/postgresql"
      version = "~> 1.24"
    }
  }
}

provider "postgresql" {
  host            = module.aurora_postgresql_v2.cluster_endpoint
  port            = 5432
  database        = var.db_database_name
  username        = var.db_master_username
  password        = random_password.db_master_password.result
  sslmode         = "require"
  connect_timeout = 15
  superuser       = false
}

resource "postgresql_role" "public_app" {
  name            = "public_app"
  login           = true
  superuser       = false
  create_database = false
  create_role     = false
  inherit         = true
  password        = random_password.db_public_app_password.result
}

resource "postgresql_role" "admin_app" {
  name            = "admin_app"
  login           = true
  superuser       = false
  create_database = false
  create_role     = false
  inherit         = true
  password        = random_password.db_admin_app_password.result
}
