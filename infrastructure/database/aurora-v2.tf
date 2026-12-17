locals {
  rds_app_env = (contains(["dev", "test", "prod"], var.app_env) ? var.app_env : "dev") # if app_env is not dev, test, or prod, default to dev
  default_instance_config = {
      auto_minor_version_upgrade      = false
      performance_insights_enabled    = true
      performance_insights_kms_key_id = data.aws_kms_alias.rds_key.arn
    }
}

data "aws_kms_alias" "rds_key" {
  name = "alias/aws/rds"
}
data "aws_caller_identity" "current" {}

resource "random_password" "db_master_password" {
  length           = 12
  special          = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}

resource "random_password" "db_public_app_password" {
  length           = 24
  special          = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}

resource "random_password" "db_admin_app_password" {
  length           = 24
  special          = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}

resource "aws_db_subnet_group" "db_subnet_group" {
  description = "For Aurora cluster ${var.db_cluster_name}"
  name        = "${var.db_cluster_name}-subnet-group"
  subnet_ids  = [ for s in data.aws_subnet.data : s.id ]

  tags = {
    managed-by = "terraform"
  }

  tags_all = {
    managed-by = "terraform"
  }
}

data "aws_rds_engine_version" "postgresql" {
  engine  = "aurora-postgresql"
  version = "16"
  latest  = true
}

resource "aws_db_parameter_group" "db_postgresql" {
  name        = "${var.db_cluster_name}-parameter-group"
  family      = "aurora-postgresql16"
  description = "${var.db_cluster_name}-parameter-group"
  tags = {
    managed-by = "terraform"
  }
}

resource "aws_rds_cluster_parameter_group" "db_postgresql" {
  name        = "${var.db_cluster_name}-cluster-parameter-group"
  family      = "aurora-postgresql16"
  description = "${var.db_cluster_name}-cluster-parameter-group"
  tags = {
    managed-by = "terraform"
  }

  parameter {
    name  = "shared_preload_libraries"
    value = "pg_cron"
    apply_method = "pending-reboot"
  }

  parameter {
    name  = "cron.database_name"
    value = var.db_database_name
    apply_method = "pending-reboot"
  }
}

resource "aws_secretsmanager_secret" "db_mastercreds_secret" {
  name = "aurora-postgis-db-master-creds-${var.target_env}_${var.app_env}"

  tags = {
    managed-by = "terraform"
  }
}

resource "aws_secretsmanager_secret_version" "db_mastercreds_secret_version" {
  secret_id     = aws_secretsmanager_secret.db_mastercreds_secret.id
  secret_string = <<EOF
   {
    "username": "${var.db_master_username}",
    "password": "${random_password.db_master_password.result}"
   }
EOF
}

resource "aws_secretsmanager_secret" "db_public_app_creds_secret" {
  name = "aurora-postgis-db-public-app-creds-${var.target_env}_${var.app_env}"

  tags = {
    managed-by = "terraform"
  }
}

resource "aws_secretsmanager_secret_version" "db_public_app_creds_secret_version" {
  secret_id = aws_secretsmanager_secret.db_public_app_creds_secret.id
  secret_string = <<EOF
   {
    "username": "public_app",
    "password": "${random_password.db_public_app_password.result}"
   }
EOF
}

resource "aws_secretsmanager_secret" "db_admin_app_creds_secret" {
  name = "aurora-postgis-db-admin-app-creds-${var.target_env}_${var.app_env}"

  tags = {
    managed-by = "terraform"
  }
}

resource "aws_secretsmanager_secret_version" "db_admin_app_creds_secret_version" {
  secret_id = aws_secretsmanager_secret.db_admin_app_creds_secret.id
  secret_string = <<EOF
   {
    "username": "admin_app",
    "password": "${random_password.db_admin_app_password.result}"
   }
EOF
}

module "aurora_postgresql_v2" {
  source = "terraform-aws-modules/rds-aurora/aws"
  # Needs aws >= 6.61, which is what terraform/database/terragrunt.hcl pins.
  # If a newer version raises the floor again, bump both together.
  version = "10.4.1"

  name              = var.db_cluster_name
  engine            = data.aws_rds_engine_version.postgresql.engine
  engine_mode       = "provisioned"
  engine_version    = data.aws_rds_engine_version.postgresql.version
  storage_encrypted = true
  database_name     = var.db_database_name

  enable_http_endpoint = contains(["dev", "test"], local.rds_app_env) ? true : false

  vpc_id                 = data.aws_vpc.main.id
  vpc_security_group_ids = [data.aws_security_group.data.id]
  db_subnet_group_name   = aws_db_subnet_group.db_subnet_group.name

  master_username             = var.db_master_username
  master_password_wo          = random_password.db_master_password.result
  master_password_wo_version  = 1
  manage_master_user_password = false

  create_security_group  = false
  create_db_subnet_group = false
  create_monitoring_role = false

  apply_immediately   = false
  skip_final_snapshot = true

  deletion_protection = contains(["dev", "test"], local.rds_app_env) ? false : true

  cluster_parameter_group_name             = aws_rds_cluster_parameter_group.db_postgresql.id
  cluster_db_instance_parameter_group_name = aws_db_parameter_group.db_postgresql.id

  serverlessv2_scaling_configuration = {
    min_capacity = var.min_capacity
    max_capacity = var.max_capacity
  }

  cluster_instance_class = "db.serverless"
  instances = var.ha_enabled ? {
    one = local.default_instance_config
    two = local.default_instance_config
  } : {
    one = local.default_instance_config
  }

  tags = {
    managed-by = "terraform"
  }

  enabled_cloudwatch_logs_exports = ["postgresql"]
}
