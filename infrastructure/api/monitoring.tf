# CloudWatch Dashboard
locals {
  region    = "ca-central-1"
  period    = 300
  is_prod   = contains(["prod", "production"], lower(var.app_env))
  is_admin  = var.app == "admin"
  is_public = var.app == "public"


  public_operations_with_latency = {
    getRecreationResourceById = 400
    searchRecreationResources = 1500
    getSiteOperatorById       = 300
  }

  admin_operations_with_latency = {
    getRecreationResourceSuggestions = 1500
    getRecreationResourceById        = 600
    getImagesByRecResourceId         = 800
    getImageResourceById             = 500
    createRecreationresourceImage    = 3000
    updateImageResource              = 2500
    deleteImageResource              = 1000
    getDocumentsByRecResourceId      = 800
    getDocumentResourceById          = 500
    createRecreationresourceDocument = 4000
    updateDocumentResource           = 3000
    deleteDocumentResource           = 1500
  }

  # SNCSC tuning: tighter thresholds and faster alarm cadence in prod.
  sncsc_latency_thresholds = {
    createRecreationResourceMapFeatures    = local.is_prod ? 3000 : 5000
    createOrGetExhibitAByApplicationGuid   = local.is_prod ? 2500 : 4000
    updateSpatialSubmissionStatusFromSncsc = local.is_prod ? 1500 : 3000
  }

  sncsc_alarm_period             = local.is_prod ? 60 : 300
  sncsc_alarm_evaluation_periods = local.is_prod ? 2 : 1
  sncsc_alarm_datapoints         = local.is_prod ? 2 : 1

  sncsc_operations = [
    {
      operation = "createRecreationResourceMapFeatures"
      method    = "POST"
      threshold = local.sncsc_latency_thresholds["createRecreationResourceMapFeatures"]
    },
    {
      operation = "createOrGetExhibitAByApplicationGuid"
      method    = "POST"
      threshold = local.sncsc_latency_thresholds["createOrGetExhibitAByApplicationGuid"]
    },
    {
      operation = "updateSpatialSubmissionStatusFromSncsc"
      method    = "PUT"
      threshold = local.sncsc_latency_thresholds["updateSpatialSubmissionStatusFromSncsc"]
    }
  ]

  sncsc_operations_map = {
    for op in local.sncsc_operations : op.operation => op
  }


  # Define namespaces and their configurations
  api_configs = {
    public = {
      namespace          = "RecreationSitesAndTrailsBCPublicAPI-${var.app_env}"
      operations         = keys(local.public_operations_with_latency)
      latency_thresholds = local.public_operations_with_latency
    }
    admin = {
      namespace          = "RecreationSitesAndTrailsBCAdminAPI-${var.app_env}"
      operations         = keys(local.admin_operations_with_latency)
      latency_thresholds = local.admin_operations_with_latency
    }
  }

  # Flatten operations and metrics for all APIs
  all_operations = flatten([
    for api_type, config in local.api_configs : [
      for op in config.operations : {
        api_type  = api_type
        operation = op
        namespace = config.namespace
        threshold = config.latency_thresholds[op]
      }
    ] if api_type == var.app
  ])

  client_error_metrics = [
    for op_config in local.all_operations :
    [op_config.namespace, "ErrorCount", "Operation", op_config.operation, "ErrorType", "ClientError"]
  ]

  server_error_metrics = [
    for op_config in local.all_operations :
    [op_config.namespace, "ErrorCount", "Operation", op_config.operation, "ErrorType", "ServerError"]
  ]

  request_count_metrics = [
    for op_config in local.all_operations :
    [op_config.namespace, "RequestCount", "Operation", op_config.operation]
  ]

  latency_tm99_metrics = [
    for op_config in local.all_operations :
    [op_config.namespace, "RequestLatency", "Operation", op_config.operation, "Method", "GET", { stat = "tm99" }]
  ]

  latency_tm95_metrics = [
    for op_config in local.all_operations :
    [op_config.namespace, "RequestLatency", "Operation", op_config.operation, "Method", "GET", { stat = "tm95" }]
  ]

  # Thresholds for errors
  server_error_threshold = 5
  client_error_threshold = 20

  act_route   = "act/advisories"
  sncsc_route = "sncsc/spatial-submissions"
  # SNCSC calls exhibit-a too, staff can as well
  exhibit_a_route = "exhibit-a"
  bcgw_route      = "bcgw"

  # Routes covered by the request failure middleware in the admin backend.
  # Add a route here and to INTEGRATION_ROUTES in app.ts, nothing else
  # is needed.
  integration_routes = {
    (local.act_route)       = "ACT advisories"
    (local.sncsc_route)     = "SNCSC spatial submissions"
    (local.exhibit_a_route) = "Exhibit A (SNCSC)"
    (local.bcgw_route)      = "BCGW replication"
  }

  # only the admin backend serves these routes
  app_integration_routes = local.is_admin ? local.integration_routes : {}

  # BCGW replication endpoints, for the inbound panels on the integrations dashboard
  bcgw_operations = {
    getBcgwClosuresFullyAttributed     = "GET"
    getBcgwClosuresShort               = "GET"
    getBcgwRecreationLines             = "GET"
    getBcgwRecreationPolygons          = "GET"
    getBcgwClosuresFullyAttributedPage = "GET"
    getBcgwClosuresShortPage           = "GET"
    getBcgwRecreationLinesPage         = "GET"
    getBcgwRecreationPolygonsPage      = "GET"
    runBcgwExport                      = "POST"
  }

  # Calls we make to external systems, per backend. Integration and operation
  # names have to match what trackedFetch / trackExternalCall send.
  external_operations = {
    admin = {
      SNCSC        = ["getOauthToken", "createStatusRequest", "fetchAdjudicationReport"]
      ForestClient = ["searchClients", "findClientByClientNumber", "getClientLocations", "getClientLocation", "findClientByAcronym"]
      ArcGIS       = ["queryBcgsMapSheets", "getMapServerLayers", "exportWebMap", "downloadMapImage"]
    }
    public = {
      BCGW         = ["queryBcgwLayer"]
      ForestClient = ["findClientByClientNumber"]
    }
  }
  app_external_operations = local.external_operations[var.app]
  app_namespace           = local.api_configs[var.app].namespace

  external_error_types = ["ClientError", "ServerError", "Timeout", "NetworkError"]
  # client errors are usually our bug and show on the dashboard, the alarm is
  # for the other side being down
  external_alarm_error_types = ["ServerError", "Timeout", "NetworkError"]
  external_error_threshold   = 5

  log_group = "/ecs/${var.app_name}/api"

  # integrations dashboard layout: 7 rows per external system, then the BCGW
  # inbound section (admin only), then the failures table
  integration_rows = [
    for idx, name in sort(keys(local.app_external_operations)) : {
      name       = name
      operations = local.app_external_operations[name]
      y          = 6 + idx * 7
    }
  ]
  bcgw_section_y     = 6 + length(local.integration_rows) * 7
  integration_logs_y = local.bcgw_section_y + (local.is_admin ? 7 : 0)

  external_failures_query = join(" | ", [
    "SOURCE '${local.log_group}'",
    "fields @timestamp, integration, operation, status, errorType, durationMs, errorMessage, responseExcerpt, requestId",
    "filter logType = 'external_call' and outcome = 'failure'",
    "sort @timestamp desc",
    "limit 50",
  ])

  # ACT endpoints and the method each answers on, for the latency dimension
  act_operations = {
    upsertActAdvisory     = "POST"
    bulkUpsertActAdvisory = "POST"
    updateActAdvisory     = "PUT"
    deleteActAdvisory     = "DELETE"
  }

  # CloudWatch matches dimension values exactly, so these have to be listed
  act_failure_status_codes = ["400", "401", "403", "404", "409", "422", "500", "502", "503"]

  # same idea for the other integration routes
  route_failure_status_codes = ["400", "401", "403", "404", "409", "422", "500", "502", "503"]

  # Period and evaluation period for alarms
  alarm_period       = 60 # 1 minute
  evaluation_periods = 2  # Check for 2 consecutive periods

  alarm_alert_email_recipients = split(",", var.alarm_alert_email_recipients)

  common_resource_tags = {
    Environment = var.app_env
    Project     = "RecreationSitesAndTrailsBC"
    ManagedBy   = "Terraform"
  }
}

# Public API Dashboard
resource "aws_cloudwatch_dashboard" "public_dashboard" {
  count = local.is_public ? 1 : 0

  dashboard_name = "RecreationSitesAndTrailsBC-PublicAPI-${var.app_env}"

  dashboard_body = jsonencode({
    widgets = [
      # Dashboard Header
      {
        type   = "text"
        x      = 0
        y      = 0
        width  = 24
        height = 2
        properties = {
          markdown = "# Recreation Sites & Trails BC - Public API Dashboard (${var.app_env})\nMonitor request volume, error rates, and latency for Public API operations.\n_All metrics are shown in 5-minute intervals._"
        }
      },

      {
        type   = "alarm"
        x      = 0
        y      = 2
        width  = 24
        height = 6
        properties = {
          title = "🔔 Alarm Status - Public API"
          alarms = concat(
            [for key, alarm in aws_cloudwatch_metric_alarm.api_latency_alarms : alarm.arn if startswith(key, "public-")],
            [for key, alarm in aws_cloudwatch_metric_alarm.api_server_error_alarms : alarm.arn if startswith(key, "public-")],
            [for key, alarm in aws_cloudwatch_metric_alarm.api_client_error_alarms : alarm.arn if startswith(key, "public-")]
          )
        }
      },

      # Request Count
      {
        type   = "metric"
        x      = 0
        y      = 8
        width  = 24
        height = 6
        properties = {
          title   = "📊 [Traffic] Public API Request Volume by Operation (5 min)"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          metrics = [
            for op_config in local.all_operations :
            [op_config.namespace, "RequestCount", "Operation", op_config.operation]
            if op_config.api_type == "public"
          ]
        }
      },

      # Section Header for Errors
      {
        type   = "text"
        x      = 0
        y      = 14
        width  = 24
        height = 2
        properties = {
          markdown = "## ⚠️ Error Metrics - Public API\nClient (4xx) and Server (5xx) errors for Public API operations."
        }
      },

      # Client & Server Errors side by side
      {
        type   = "metric"
        x      = 0
        y      = 16
        width  = 12
        height = 6
        properties = {
          title   = "⚠️ Client Errors by Operation"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          yAxis   = { left = { label = "Count" } }
          metrics = [
            for op_config in local.all_operations :
            [op_config.namespace, "ErrorCount", "Operation", op_config.operation, "ErrorType", "ClientError"]
            if op_config.api_type == "public"
          ]
          annotations = {
            horizontal = [
              {
                value = local.client_error_threshold
                label = "Alarm: >${local.client_error_threshold} for ${local.evaluation_periods * local.period / 60} min"
                color = "#FF9900"
              }
            ]
          }
        }
      },
      {
        type   = "metric"
        x      = 12
        y      = 16
        width  = 12
        height = 6
        properties = {
          title   = "🚨 Server Errors by Operation"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          yAxis   = { left = { label = "Count" } }
          metrics = [
            for op_config in local.all_operations :
            [op_config.namespace, "ErrorCount", "Operation", op_config.operation, "ErrorType", "ServerError"]
            if op_config.api_type == "public"
          ]
          annotations = {
            horizontal = [
              {
                value = local.server_error_threshold
                label = "Alarm: >${local.server_error_threshold} for ${local.evaluation_periods * local.period / 60} min"
                color = "#FF9900"
              }
            ]
          }
        }
      },

      # Section Header for Latency
      {
        type   = "text"
        x      = 0
        y      = 22
        width  = 24
        height = 2
        properties = {
          markdown = "## ⏱️ Request Latency Metrics - Public API\nTracking 95th and 99th percentile latency for Public API operations."
        }
      },

      # Combined Latency Overview - All Operations
      {
        type   = "metric"
        x      = 0
        y      = 24
        width  = 24
        height = 6
        properties = {
          title  = "⏱️ Public API Latency Overview - All Operations (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            for op_config in local.all_operations :
            [op_config.namespace, "RequestLatency", "Operation", op_config.operation, "Method", "GET", { stat = "tm99" }]
            if op_config.api_type == "public"
          ]
        }
      },

      # Individual operation widgets with specific thresholds
      {
        type   = "metric"
        x      = 0
        y      = 30
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ searchRecreationResources - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.public.namespace, "RequestLatency", "Operation", "searchRecreationResources", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.public.latency_thresholds["searchRecreationResources"]
                label = "Threshold: ${local.api_configs.public.latency_thresholds["searchRecreationResources"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      },
      {
        type   = "metric"
        x      = 8
        y      = 30
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ getRecreationResourceById - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.public.namespace, "RequestLatency", "Operation", "getRecreationResourceById", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.public.latency_thresholds["getRecreationResourceById"]
                label = "Threshold: ${local.api_configs.public.latency_thresholds["getRecreationResourceById"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      },
      {
        type   = "metric"
        x      = 16
        y      = 30
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ getSiteOperatorById - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.public.namespace, "RequestLatency", "Operation", "getSiteOperatorById", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.public.latency_thresholds["getSiteOperatorById"]
                label = "Threshold: ${local.api_configs.public.latency_thresholds["getSiteOperatorById"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      }
    ]
  })
}

# Admin API Dashboard
resource "aws_cloudwatch_dashboard" "admin_dashboard" {
  count = local.is_admin ? 1 : 0

  dashboard_name = "RecreationSitesAndTrailsBC-AdminAPI-${var.app_env}"

  dashboard_body = jsonencode({
    widgets = [
      # Dashboard Header
      {
        type   = "text"
        x      = 0
        y      = 0
        width  = 24
        height = 2
        properties = {
          markdown = "# Recreation Sites & Trails BC - Admin API Dashboard (${var.app_env})\nMonitor request volume, error rates, and latency for Admin API operations.\n_All metrics are shown in 5-minute intervals._"
        }
      },

      {
        type   = "alarm"
        x      = 0
        y      = 2
        width  = 24
        height = 6
        properties = {
          title = "🔔 Alarm Status - Admin API"
          alarms = concat(
            [for key, alarm in aws_cloudwatch_metric_alarm.api_latency_alarms : alarm.arn if startswith(key, "admin-")],
            [for key, alarm in aws_cloudwatch_metric_alarm.api_server_error_alarms : alarm.arn if startswith(key, "admin-")],
            [for key, alarm in aws_cloudwatch_metric_alarm.api_client_error_alarms : alarm.arn if startswith(key, "admin-")],
            [for alarm in aws_cloudwatch_metric_alarm.integration_route_failure_alarms : alarm.arn]
          )
        }
      },

      # Request Count
      {
        type   = "metric"
        x      = 0
        y      = 8
        width  = 24
        height = 6
        properties = {
          title   = "📊 [Traffic] Admin API Request Volume by Operation (5 min)"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          metrics = [
            for op_config in local.all_operations :
            [op_config.namespace, "RequestCount", "Operation", op_config.operation]
            if op_config.api_type == "admin"
          ]
        }
      },

      # Section Header for Errors
      {
        type   = "text"
        x      = 0
        y      = 14
        width  = 24
        height = 2
        properties = {
          markdown = "## ⚠️ Error Metrics - Admin API\nClient (4xx) and Server (5xx) errors for Admin API operations."
        }
      },

      # Client & Server Errors side by side
      {
        type   = "metric"
        x      = 0
        y      = 16
        width  = 12
        height = 6
        properties = {
          title   = "⚠️ Client Errors by Operation"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          yAxis   = { left = { label = "Count" } }
          metrics = [
            for op_config in local.all_operations :
            [op_config.namespace, "ErrorCount", "Operation", op_config.operation, "ErrorType", "ClientError"]
            if op_config.api_type == "admin"
          ]
          annotations = {
            horizontal = [
              {
                value = local.client_error_threshold
                label = "Alarm: >${local.client_error_threshold} for ${local.evaluation_periods * local.period / 60} min"
                color = "#FF9900"
              }
            ]
          }
        }
      },
      {
        type   = "metric"
        x      = 12
        y      = 16
        width  = 12
        height = 6
        properties = {
          title   = "🚨 Server Errors by Operation"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          yAxis   = { left = { label = "Count" } }
          metrics = [
            for op_config in local.all_operations :
            [op_config.namespace, "ErrorCount", "Operation", op_config.operation, "ErrorType", "ServerError"]
            if op_config.api_type == "admin"
          ]
          annotations = {
            horizontal = [
              {
                value = local.server_error_threshold
                label = "Alarm: >${local.server_error_threshold} for ${local.evaluation_periods * local.period / 60} min"
                color = "#FF9900"
              }
            ]
          }
        }
      },

      # Section Header for Latency
      {
        type   = "text"
        x      = 0
        y      = 22
        width  = 24
        height = 2
        properties = {
          markdown = "## ⏱️ Request Latency Metrics - Admin API\nTracking 95th and 99th percentile latency for Admin API operations."
        }
      },

      # Combined Latency Overview - All Operations
      {
        type   = "metric"
        x      = 0
        y      = 24
        width  = 24
        height = 6
        properties = {
          title  = "⏱️ Admin API Latency Overview - All Operations (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            for op_config in local.all_operations :
            [op_config.namespace, "RequestLatency", "Operation", op_config.operation, "Method", "GET", { stat = "tm99" }]
            if op_config.api_type == "admin"
          ]
        }
      },

      # Individual operation widgets with specific thresholds - Row 1
      {
        type   = "metric"
        x      = 0
        y      = 30
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ getRecreationResourceSuggestions - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.admin.namespace, "RequestLatency", "Operation", "getRecreationResourceSuggestions", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.admin.latency_thresholds["getRecreationResourceSuggestions"]
                label = "Threshold: ${local.api_configs.admin.latency_thresholds["getRecreationResourceSuggestions"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      },
      {
        type   = "metric"
        x      = 8
        y      = 30
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ getRecreationResourceById - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.admin.namespace, "RequestLatency", "Operation", "getRecreationResourceById", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.admin.latency_thresholds["getRecreationResourceById"]
                label = "Threshold: ${local.api_configs.admin.latency_thresholds["getRecreationResourceById"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      },
      {
        type   = "metric"
        x      = 16
        y      = 30
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ getImagesByRecResourceId - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.admin.namespace, "RequestLatency", "Operation", "getImagesByRecResourceId", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.admin.latency_thresholds["getImagesByRecResourceId"]
                label = "Threshold: ${local.api_configs.admin.latency_thresholds["getImagesByRecResourceId"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      },

      # Row 2
      {
        type   = "metric"
        x      = 0
        y      = 36
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ getImageResourceById - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.admin.namespace, "RequestLatency", "Operation", "getImageResourceById", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.admin.latency_thresholds["getImageResourceById"]
                label = "Threshold: ${local.api_configs.admin.latency_thresholds["getImageResourceById"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      },
      {
        type   = "metric"
        x      = 8
        y      = 36
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ createRecreationresourceImage - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.admin.namespace, "RequestLatency", "Operation", "createRecreationresourceImage", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.admin.latency_thresholds["createRecreationresourceImage"]
                label = "Threshold: ${local.api_configs.admin.latency_thresholds["createRecreationresourceImage"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      },
      {
        type   = "metric"
        x      = 16
        y      = 36
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ updateImageResource - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.admin.namespace, "RequestLatency", "Operation", "updateImageResource", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.admin.latency_thresholds["updateImageResource"]
                label = "Threshold: ${local.api_configs.admin.latency_thresholds["updateImageResource"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      },

      # Row 3
      {
        type   = "metric"
        x      = 0
        y      = 42
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ deleteImageResource - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.admin.namespace, "RequestLatency", "Operation", "deleteImageResource", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.admin.latency_thresholds["deleteImageResource"]
                label = "Threshold: ${local.api_configs.admin.latency_thresholds["deleteImageResource"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      },
      {
        type   = "metric"
        x      = 8
        y      = 42
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ getDocumentsByRecResourceId - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.admin.namespace, "RequestLatency", "Operation", "getDocumentsByRecResourceId", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.admin.latency_thresholds["getDocumentsByRecResourceId"]
                label = "Threshold: ${local.api_configs.admin.latency_thresholds["getDocumentsByRecResourceId"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      },
      {
        type   = "metric"
        x      = 16
        y      = 42
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ getDocumentResourceById - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.admin.namespace, "RequestLatency", "Operation", "getDocumentResourceById", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.admin.latency_thresholds["getDocumentResourceById"]
                label = "Threshold: ${local.api_configs.admin.latency_thresholds["getDocumentResourceById"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      },

      # Row 4
      {
        type   = "metric"
        x      = 0
        y      = 48
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ createRecreationresourceDocument - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.admin.namespace, "RequestLatency", "Operation", "createRecreationresourceDocument", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.admin.latency_thresholds["createRecreationresourceDocument"]
                label = "Threshold: ${local.api_configs.admin.latency_thresholds["createRecreationresourceDocument"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      },
      {
        type   = "metric"
        x      = 8
        y      = 48
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ updateDocumentResource - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.admin.namespace, "RequestLatency", "Operation", "updateDocumentResource", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.admin.latency_thresholds["updateDocumentResource"]
                label = "Threshold: ${local.api_configs.admin.latency_thresholds["updateDocumentResource"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      },
      {
        type   = "metric"
        x      = 16
        y      = 48
        width  = 8
        height = 6
        properties = {
          title  = "⏱️ deleteDocumentResource - Latency (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            [local.api_configs.admin.namespace, "RequestLatency", "Operation", "deleteDocumentResource", "Method", "GET", { stat = "tm99" }]
          ]
          annotations = {
            horizontal = [
              {
                value = local.api_configs.admin.latency_thresholds["deleteDocumentResource"]
                label = "Threshold: ${local.api_configs.admin.latency_thresholds["deleteDocumentResource"]}ms"
                color = "#FF9900"
              }
            ]
          }
        }
      }
    ]
  })
}

# SNCSC Integration Dashboard - admin only, everything SNCSC goes through the admin API
resource "aws_cloudwatch_dashboard" "sncsc_dashboard" {
  count = local.is_admin ? 1 : 0

  dashboard_name = "RecreationSitesAndTrailsBC-SNCSCAPI-${var.app_env}"

  dashboard_body = jsonencode({
    widgets = concat([
      {
        type   = "text"
        x      = 0
        y      = 0
        width  = 24
        height = 2
        properties = {
          markdown = "# Recreation Sites & Trails BC - SNCSC Integration Dashboard (${var.app_env})\nBoth directions: SNCSC calling RST (status updates, Exhibit A) and RST calling SNCSC (token, status requests, adjudication reports).\n_All metrics are shown in 5-minute intervals._"
        }
      },
      {
        type   = "alarm"
        x      = 0
        y      = 2
        width  = 24
        height = 6
        properties = {
          title = "🔔 Alarm Status - SNCSC Integration"
          alarms = concat(
            [for _, alarm in aws_cloudwatch_metric_alarm.sncsc_inbound_latency_alarms : alarm.arn],
            [for _, alarm in aws_cloudwatch_metric_alarm.sncsc_inbound_server_error_alarms : alarm.arn],
            [for _, alarm in aws_cloudwatch_metric_alarm.sncsc_inbound_client_error_alarms : alarm.arn],
            [for route in [local.sncsc_route, local.exhibit_a_route] : aws_cloudwatch_metric_alarm.integration_route_failure_alarms[route].arn],
            [aws_cloudwatch_metric_alarm.external_error_alarms["SNCSC"].arn]
          )
        }
      },

      # Inbound
      {
        type   = "text"
        x      = 0
        y      = 8
        width  = 24
        height = 2
        properties = {
          markdown = "## ⬅️ Inbound - Requests reaching RST\n`createRecreationResourceMapFeatures` is called by staff, it's here because it sends the SNCSC status request."
        }
      },
      {
        type   = "metric"
        x      = 0
        y      = 10
        width  = 24
        height = 6
        properties = {
          title   = "📊 Inbound Request Volume by Operation (5 min)"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          yAxis   = { left = { label = "Count" } }
          metrics = [
            for op in local.sncsc_operations :
            [local.api_configs.admin.namespace, "RequestCount", "Operation", op.operation]
          ]
        }
      },
      {
        type   = "metric"
        x      = 0
        y      = 16
        width  = 12
        height = 6
        properties = {
          title   = "⚠️ Inbound Client Errors (4xx)"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          yAxis   = { left = { label = "Count" } }
          metrics = [
            for op in local.sncsc_operations :
            [local.api_configs.admin.namespace, "ErrorCount", "Operation", op.operation, "ErrorType", "ClientError"]
          ]
        }
      },
      {
        type   = "metric"
        x      = 12
        y      = 16
        width  = 12
        height = 6
        properties = {
          title   = "🚨 Inbound Server Errors (5xx)"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          yAxis   = { left = { label = "Count" } }
          metrics = [
            for op in local.sncsc_operations :
            [local.api_configs.admin.namespace, "ErrorCount", "Operation", op.operation, "ErrorType", "ServerError"]
          ]
        }
      },
      {
        type   = "metric"
        x      = 0
        y      = 22
        width  = 12
        height = 6
        properties = {
          title   = "🚨 Inbound Failures by Route (incl. 401 / 403)"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          yAxis   = { left = { label = "Count" } }
          metrics = [
            for route in [local.sncsc_route, local.exhibit_a_route] :
            [local.api_configs.admin.namespace, "RequestFailureCount", "Route", route, { label = route }]
          ]
        }
      },
      {
        type   = "metric"
        x      = 12
        y      = 22
        width  = 12
        height = 6
        properties = {
          title   = "🚨 Inbound Failures by Status Code"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          yAxis   = { left = { label = "Count" } }
          metrics = flatten([
            for route in [local.sncsc_route, local.exhibit_a_route] : [
              for status in local.route_failure_status_codes :
              [local.api_configs.admin.namespace, "RequestFailureCount", "Route", route, "StatusCode", status, { label = "${route} ${status}" }]
            ]
          ])
        }
      },
      {
        type   = "metric"
        x      = 0
        y      = 28
        width  = 24
        height = 6
        properties = {
          title  = "⏱️ Inbound Latency Overview (TM95/TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = concat(
            [
              for op in local.sncsc_operations :
              [local.api_configs.admin.namespace, "RequestLatency", "Operation", op.operation, "Method", op.method, { stat = "tm95", label = "${op.operation} (tm95)" }]
            ],
            [
              for op in local.sncsc_operations :
              [local.api_configs.admin.namespace, "RequestLatency", "Operation", op.operation, "Method", op.method, { stat = "tm99", label = "${op.operation} (tm99)" }]
            ]
          )
        }
      },
      ],

      # one latency widget per inbound operation, with its alarm threshold
      [
        for idx, op in local.sncsc_operations : {
          type   = "metric"
          x      = idx * 8
          y      = 34
          width  = 8
          height = 6
          properties = {
            title  = "${op.operation} Latency (TM99)"
            region = local.region
            period = local.period
            view   = "timeSeries"
            yAxis  = { left = { label = "Milliseconds" } }
            metrics = [
              [local.api_configs.admin.namespace, "RequestLatency", "Operation", op.operation, "Method", op.method, { stat = "tm99" }]
            ]
            annotations = {
              horizontal = [
                {
                  value = op.threshold
                  label = "Threshold: ${op.threshold}ms"
                  color = "#FF9900"
                }
              ]
            }
          }
        }
      ],

      # Outbound
      [
        {
          type   = "text"
          x      = 0
          y      = 40
          width  = 24
          height = 2
          properties = {
            markdown = "## ➡️ Outbound - RST calling SNCSC\nEvery token attempt is counted, so a few token client errors next to a successful status request just means a fallback auth style was used."
          }
        },
        {
          type   = "metric"
          x      = 0
          y      = 42
          width  = 8
          height = 6
          properties = {
            title   = "📊 Outbound Volume by Operation"
            region  = local.region
            stat    = "Sum"
            period  = local.period
            view    = "timeSeries"
            stacked = false
            yAxis   = { left = { label = "Count" } }
            metrics = [
              for op in local.external_operations.admin.SNCSC :
              [local.api_configs.admin.namespace, "ExternalRequestCount", "Integration", "SNCSC", "Operation", op]
            ]
          }
        },
        {
          type   = "metric"
          x      = 8
          y      = 42
          width  = 8
          height = 6
          properties = {
            title   = "🚨 Outbound Errors by Type"
            region  = local.region
            stat    = "Sum"
            period  = local.period
            view    = "timeSeries"
            stacked = false
            yAxis   = { left = { label = "Count" } }
            metrics = [
              for error_type in local.external_error_types :
              [local.api_configs.admin.namespace, "ExternalErrorCount", "Integration", "SNCSC", "ErrorType", error_type, { label = error_type }]
            ]
          }
        },
        {
          type   = "metric"
          x      = 16
          y      = 42
          width  = 8
          height = 6
          properties = {
            title  = "⏱️ Outbound Latency by Operation (TM99)"
            region = local.region
            period = local.period
            view   = "timeSeries"
            yAxis  = { left = { label = "Milliseconds" } }
            metrics = [
              for op in local.external_operations.admin.SNCSC :
              [local.api_configs.admin.namespace, "ExternalRequestLatency", "Integration", "SNCSC", "Operation", op, { stat = "tm99" }]
            ]
          }
        },
        {
          type   = "log"
          x      = 0
          y      = 48
          width  = 24
          height = 8
          properties = {
            title  = "🔎 Recent SNCSC Failures (both directions)"
            region = local.region
            view   = "table"
            query = join(" | ", [
              "SOURCE '${local.log_group}'",
              "fields @timestamp, logType, operation, route, status, errorType, errorMessage, responseExcerpt, clientId, requestId",
              "filter (logType = 'external_call' and integration = 'SNCSC' and outcome = 'failure') or (logType = 'integration_request_failure' and (route = '${local.sncsc_route}' or route = '${local.exhibit_a_route}'))",
              "sort @timestamp desc",
              "limit 50",
            ])
          }
        }
      ]
    )
  })
}

# ACT Integration Dashboard - admin only, ACT publishes to the admin namespace
resource "aws_cloudwatch_dashboard" "act_api_dashboard" {
  count = var.app == "admin" ? 1 : 0

  dashboard_name = "RecreationSitesAndTrailsBC-ActAPI-${var.app_env}"

  dashboard_body = jsonencode({
    widgets = [
      # Dashboard Header
      {
        type   = "text"
        x      = 0
        y      = 0
        width  = 24
        height = 2
        properties = {
          markdown = "# Recreation Sites & Trails BC - ACT Integration Dashboard (${var.app_env})\nAdvisory changes pushed into RST by the ACT integration, under `/api/v1/act/advisories`.\n_All metrics are shown in 5-minute intervals._"
        }
      },

      {
        type   = "alarm"
        x      = 0
        y      = 2
        width  = 24
        height = 6
        properties = {
          title  = "🔔 Alarm Status - ACT Integration"
          alarms = [aws_cloudwatch_metric_alarm.integration_route_failure_alarms[local.act_route].arn]
        }
      },

      # Section Header for Traffic
      {
        type   = "text"
        x      = 0
        y      = 8
        width  = 24
        height = 2
        properties = {
          markdown = "## 📊 Traffic - Requests Reaching Handlers\nPer-endpoint counts from the metrics interceptor. Requests rejected by the auth guards never reach it, so 401s and 403s are **not** counted here - see Failures below for the complete picture."
        }
      },

      # Request Count
      {
        type   = "metric"
        x      = 0
        y      = 10
        width  = 24
        height = 6
        properties = {
          title   = "📊 [Traffic] ACT Request Volume by Endpoint (5 min)"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          yAxis   = { left = { label = "Count" } }
          metrics = [
            for op in keys(local.act_operations) :
            [local.api_configs.admin.namespace, "RequestCount", "Operation", op]
          ]
        }
      },

      # Section Header for Failures
      {
        type   = "text"
        x      = 0
        y      = 16
        width  = 24
        height = 2
        properties = {
          markdown = "## 🚨 Failures - Every 4xx / 5xx\nRecorded by the route failure middleware on every failed response, including the auth rejections missing from Traffic above. Route-level only, so these cannot be attributed to an individual endpoint. Any failure at all raises the alarm."
        }
      },

      # Total failures and the status code breakdown side by side
      {
        type   = "metric"
        x      = 0
        y      = 18
        width  = 12
        height = 6
        properties = {
          title   = "🚨 ACT Request Failures - Total"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          yAxis   = { left = { label = "Count" } }
          metrics = [
            [local.api_configs.admin.namespace, "RequestFailureCount", "Route", local.act_route, { label = "All failures" }]
          ]
        }
      },
      {
        type   = "metric"
        x      = 12
        y      = 18
        width  = 12
        height = 6
        properties = {
          title   = "🚨 ACT Request Failures by Status Code"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          yAxis   = { left = { label = "Count" } }
          metrics = [
            for status in local.act_failure_status_codes :
            [local.api_configs.admin.namespace, "RequestFailureCount", "Route", local.act_route, "StatusCode", status, { label = "HTTP ${status}" }]
          ]
        }
      },

      # Section Header for Per-Endpoint Detail
      {
        type   = "text"
        x      = 0
        y      = 24
        width  = 24
        height = 2
        properties = {
          markdown = "## ⚠️ Per-Endpoint Errors & Latency\nBroken down by endpoint, for requests that reached a handler."
        }
      },

      # Client & Server Errors side by side
      {
        type   = "metric"
        x      = 0
        y      = 26
        width  = 12
        height = 6
        properties = {
          title   = "⚠️ Client Errors by Endpoint"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          yAxis   = { left = { label = "Count" } }
          metrics = [
            for op in keys(local.act_operations) :
            [local.api_configs.admin.namespace, "ErrorCount", "Operation", op, "ErrorType", "ClientError"]
          ]
        }
      },
      {
        type   = "metric"
        x      = 12
        y      = 26
        width  = 12
        height = 6
        properties = {
          title   = "🚨 Server Errors by Endpoint"
          region  = local.region
          stat    = "Sum"
          period  = local.period
          view    = "timeSeries"
          stacked = false
          yAxis   = { left = { label = "Count" } }
          metrics = [
            for op in keys(local.act_operations) :
            [local.api_configs.admin.namespace, "ErrorCount", "Operation", op, "ErrorType", "ServerError"]
          ]
        }
      },

      # Latency
      {
        type   = "metric"
        x      = 0
        y      = 32
        width  = 24
        height = 6
        properties = {
          title  = "⏱️ ACT Latency by Endpoint (TM99)"
          region = local.region
          period = local.period
          view   = "timeSeries"
          yAxis  = { left = { label = "Milliseconds" } }
          metrics = [
            for op, method in local.act_operations :
            [local.api_configs.admin.namespace, "RequestLatency", "Operation", op, "Method", method, { stat = "tm99" }]
          ]
        }
      },

      # Why requests failed, from the route failure middleware logs
      {
        type   = "log"
        x      = 0
        y      = 38
        width  = 24
        height = 8
        properties = {
          title  = "🔎 Recent ACT Failures"
          region = local.region
          view   = "table"
          query = join(" | ", [
            "SOURCE '${local.log_group}'",
            "fields @timestamp, method, path, status, errorMessage, requestIds.rec_resource_id, requestIds.advisory_number, clientId, requestId",
            "filter logType = 'integration_request_failure' and route = '${local.act_route}'",
            "sort @timestamp desc",
            "limit 50",
          ])
        }
      }
    ]
  })
}

# External Integrations Dashboard - one per stack, covers every external system
# that stack talks to
resource "aws_cloudwatch_dashboard" "integrations_dashboard" {
  dashboard_name = "RecreationSitesAndTrailsBC-Integrations-${local.is_admin ? "AdminAPI" : "PublicAPI"}-${var.app_env}"

  dashboard_body = jsonencode({
    widgets = concat(
      [
        {
          type   = "text"
          x      = 0
          y      = 0
          width  = 24
          height = 2
          properties = {
            markdown = "# Recreation Sites & Trails BC - External Integrations (${var.app} API, ${var.app_env})\nCalls the ${var.app} API makes to external systems${local.is_admin ? ", plus the BCGW replication endpoints BCGW calls" : ""}. ACT and SNCSC also have their own dashboards.\n_All metrics are shown in 5-minute intervals._"
          }
        },
        {
          type   = "alarm"
          x      = 0
          y      = 2
          width  = 24
          height = 4
          properties = {
            title = "🔔 Alarm Status - External Integrations"
            alarms = concat(
              [for _, alarm in aws_cloudwatch_metric_alarm.external_error_alarms : alarm.arn],
              [for route, alarm in aws_cloudwatch_metric_alarm.integration_route_failure_alarms : alarm.arn if route == local.bcgw_route]
            )
          }
        },
      ],

      # a row per external system: header, volume, errors by type, latency
      flatten([
        for idx, integration in local.integration_rows : [
          {
            type   = "text"
            x      = 0
            y      = integration.y
            width  = 24
            height = 1
            properties = {
              markdown = "## ➡️ ${integration.name}"
            }
          },
          {
            type   = "metric"
            x      = 0
            y      = integration.y + 1
            width  = 8
            height = 6
            properties = {
              title   = "📊 ${integration.name} - Volume by Operation"
              region  = local.region
              stat    = "Sum"
              period  = local.period
              view    = "timeSeries"
              stacked = false
              yAxis   = { left = { label = "Count" } }
              metrics = [
                for op in integration.operations :
                [local.app_namespace, "ExternalRequestCount", "Integration", integration.name, "Operation", op]
              ]
            }
          },
          {
            type   = "metric"
            x      = 8
            y      = integration.y + 1
            width  = 8
            height = 6
            properties = {
              title   = "🚨 ${integration.name} - Errors by Type"
              region  = local.region
              stat    = "Sum"
              period  = local.period
              view    = "timeSeries"
              stacked = false
              yAxis   = { left = { label = "Count" } }
              metrics = [
                for error_type in local.external_error_types :
                [local.app_namespace, "ExternalErrorCount", "Integration", integration.name, "ErrorType", error_type, { label = error_type }]
              ]
            }
          },
          {
            type   = "metric"
            x      = 16
            y      = integration.y + 1
            width  = 8
            height = 6
            properties = {
              title  = "⏱️ ${integration.name} - Latency by Operation (TM99)"
              region = local.region
              period = local.period
              view   = "timeSeries"
              yAxis  = { left = { label = "Milliseconds" } }
              metrics = [
                for op in integration.operations :
                [local.app_namespace, "ExternalRequestLatency", "Integration", integration.name, "Operation", op, { stat = "tm99" }]
              ]
            }
          },
        ]
      ]),

      # BCGW calls into the admin API to pull the replication layers.
      # slice instead of a conditional, the two branches would be different tuple types
      slice([
        {
          type   = "text"
          x      = 0
          y      = local.bcgw_section_y
          width  = 24
          height = 1
          properties = {
            markdown = "## ⬅️ BCGW replication (inbound)"
          }
        },
        {
          type   = "metric"
          x      = 0
          y      = local.bcgw_section_y + 1
          width  = 8
          height = 6
          properties = {
            title   = "📊 BCGW - Request Volume by Endpoint"
            region  = local.region
            stat    = "Sum"
            period  = local.period
            view    = "timeSeries"
            stacked = false
            yAxis   = { left = { label = "Count" } }
            metrics = [
              for op in keys(local.bcgw_operations) :
              [local.api_configs.admin.namespace, "RequestCount", "Operation", op]
            ]
          }
        },
        {
          type   = "metric"
          x      = 8
          y      = local.bcgw_section_y + 1
          width  = 8
          height = 6
          properties = {
            title   = "🚨 BCGW - Failures by Status Code (incl. 401 / 403)"
            region  = local.region
            stat    = "Sum"
            period  = local.period
            view    = "timeSeries"
            stacked = false
            yAxis   = { left = { label = "Count" } }
            metrics = [
              for status in local.route_failure_status_codes :
              [local.api_configs.admin.namespace, "RequestFailureCount", "Route", local.bcgw_route, "StatusCode", status, { label = "HTTP ${status}" }]
            ]
          }
        },
        {
          type   = "metric"
          x      = 16
          y      = local.bcgw_section_y + 1
          width  = 8
          height = 6
          properties = {
            title  = "⏱️ BCGW - Latency by Endpoint (TM99)"
            region = local.region
            period = local.period
            view   = "timeSeries"
            yAxis  = { left = { label = "Milliseconds" } }
            metrics = [
              for op, method in local.bcgw_operations :
              [local.api_configs.admin.namespace, "RequestLatency", "Operation", op, "Method", method, { stat = "tm99" }]
            ]
          }
        },
      ], 0, local.is_admin ? 4 : 0),

      [
        {
          type   = "log"
          x      = 0
          y      = local.integration_logs_y
          width  = 24
          height = 8
          properties = {
            title  = "🔎 Recent External Call Failures"
            region = local.region
            view   = "table"
            query  = local.external_failures_query
          }
        }
      ]
    )
  })
}

# CloudWatch Alarms

# Latency alarms for every operation of this stack's API
resource "aws_cloudwatch_metric_alarm" "api_latency_alarms" {
  for_each = {
    for op_config in local.all_operations :
    "${op_config.api_type}-${op_config.operation}" => op_config
  }

  alarm_name          = "[${var.app_env}] High-Latency-Alarm-${each.value.api_type}-${each.value.operation}"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = local.evaluation_periods
  datapoints_to_alarm = 2
  metric_name         = "RequestLatency"
  namespace           = each.value.namespace
  period              = local.alarm_period
  statistic           = "Average"
  threshold           = each.value.threshold
  alarm_description   = "Latency for ${each.value.operation} (${each.value.api_type} API) exceeds ${each.value.threshold}ms in 2/${local.evaluation_periods} periods"
  alarm_actions       = [aws_sns_topic.alarm_topic.arn]
  treat_missing_data  = "notBreaching"

  dimensions = {
    Operation = each.value.operation
    Method    = "GET"
  }

  tags = merge(local.common_resource_tags, {
    Name = "API Monitoring Alarms - ${var.app_env}"
  })
}

# Alarm for Server Errors (5xx) across all operations
resource "aws_cloudwatch_metric_alarm" "api_server_error_alarms" {
  for_each = {
    for op_config in local.all_operations :
    "${op_config.api_type}-${op_config.operation}" => op_config
  }

  alarm_name          = "[${var.app_env}] High-Server-Error-Rate-Alarm-${each.value.api_type}-${each.value.operation}"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = local.evaluation_periods
  metric_name         = "ErrorCount"
  namespace           = each.value.namespace
  period              = local.alarm_period
  statistic           = "Sum"
  threshold           = local.server_error_threshold
  alarm_description   = "High server error rate (5xx) detected for operation ${each.value.operation} (${each.value.api_type} API)."
  alarm_actions       = [aws_sns_topic.alarm_topic.arn]
  treat_missing_data  = "notBreaching"

  dimensions = {
    ErrorType = "ServerError"
    Operation = each.value.operation
  }

  tags = merge(local.common_resource_tags, {
    Name = "API Monitoring Alarms - ${var.app_env}"
  })
}

# Alarm for Client Errors (4xx) across all operations
resource "aws_cloudwatch_metric_alarm" "api_client_error_alarms" {
  for_each = {
    for op_config in local.all_operations :
    "${op_config.api_type}-${op_config.operation}" => op_config
  }

  alarm_name          = "[${var.app_env}] High-Client-Error-Rate-Alarm-${each.value.api_type}-${each.value.operation}"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = local.evaluation_periods
  metric_name         = "ErrorCount"
  namespace           = each.value.namespace
  period              = local.alarm_period
  statistic           = "Sum"
  threshold           = local.client_error_threshold
  alarm_description   = "High client error rate (4xx) detected for operation ${each.value.operation} (${each.value.api_type} API)."
  alarm_actions       = [aws_sns_topic.alarm_topic.arn]
  treat_missing_data  = "notBreaching"

  dimensions = {
    ErrorType = "ClientError"
    Operation = each.value.operation
  }

  tags = merge(local.common_resource_tags, {
    Name = "API Monitoring Alarms - ${var.app_env}"
  })
}

# SNCSC inbound alarms (method-aware), admin only
resource "aws_cloudwatch_metric_alarm" "sncsc_inbound_latency_alarms" {
  for_each = local.is_admin ? local.sncsc_operations_map : {}

  alarm_name          = "[${var.app_env}] High-Latency-Alarm-sncsc-${each.key}"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = local.sncsc_alarm_evaluation_periods
  datapoints_to_alarm = local.sncsc_alarm_datapoints
  metric_name         = "RequestLatency"
  namespace           = local.api_configs.admin.namespace
  period              = local.sncsc_alarm_period
  statistic           = "Average"
  threshold           = each.value.threshold
  alarm_description   = "Latency for SNCSC operation ${each.key} exceeds ${each.value.threshold}ms in ${local.sncsc_alarm_datapoints}/${local.sncsc_alarm_evaluation_periods} periods"
  alarm_actions       = [aws_sns_topic.alarm_topic.arn]
  treat_missing_data  = "notBreaching"

  dimensions = {
    Operation = each.key
    Method    = each.value.method
  }

  tags = merge(local.common_resource_tags, {
    Name = "SNCSC API Latency Alarms - ${var.app_env}"
  })
}

resource "aws_cloudwatch_metric_alarm" "sncsc_inbound_server_error_alarms" {
  for_each = local.is_admin ? local.sncsc_operations_map : {}

  alarm_name          = "[${var.app_env}] High-Server-Error-Rate-Alarm-sncsc-${each.key}"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = local.sncsc_alarm_evaluation_periods
  metric_name         = "ErrorCount"
  namespace           = local.api_configs.admin.namespace
  period              = local.sncsc_alarm_period
  statistic           = "Sum"
  threshold           = local.server_error_threshold
  alarm_description   = "High server error rate (5xx) detected for SNCSC operation ${each.key}."
  alarm_actions       = [aws_sns_topic.alarm_topic.arn]
  treat_missing_data  = "notBreaching"

  dimensions = {
    ErrorType = "ServerError"
    Operation = each.key
  }

  tags = merge(local.common_resource_tags, {
    Name = "SNCSC API Error Alarms - ${var.app_env}"
  })
}

resource "aws_cloudwatch_metric_alarm" "sncsc_inbound_client_error_alarms" {
  for_each = local.is_admin ? local.sncsc_operations_map : {}

  alarm_name          = "[${var.app_env}] High-Client-Error-Rate-Alarm-sncsc-${each.key}"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = local.sncsc_alarm_evaluation_periods
  metric_name         = "ErrorCount"
  namespace           = local.api_configs.admin.namespace
  period              = local.sncsc_alarm_period
  statistic           = "Sum"
  threshold           = local.client_error_threshold
  alarm_description   = "High client error rate (4xx) detected for SNCSC operation ${each.key}."
  alarm_actions       = [aws_sns_topic.alarm_topic.arn]
  treat_missing_data  = "notBreaching"

  dimensions = {
    ErrorType = "ClientError"
    Operation = each.key
  }

  tags = merge(local.common_resource_tags, {
    Name = "SNCSC API Error Alarms - ${var.app_env}"
  })
}

# Alarm for any failed request on an integration route, wherever it failed in
# the pipeline (auth guard, validation, handler, unmatched subpath). Backed by
# the request failure middleware, so this also covers the 401 / 403 cases the
# metrics interceptor never sees.
resource "aws_cloudwatch_metric_alarm" "integration_route_failure_alarms" {
  for_each = local.app_integration_routes

  alarm_name          = "[${var.app_env}] Integration-Request-Failure-Alarm-${each.key}"
  comparison_operator = "GreaterThanThreshold"
  threshold           = 0
  evaluation_periods  = 1
  datapoints_to_alarm = 1
  metric_name         = "RequestFailureCount"
  namespace           = local.api_configs.admin.namespace
  period              = local.alarm_period
  statistic           = "Sum"
  alarm_description   = "At least one request to ${each.value} (${each.key}) failed with a 4xx or 5xx."
  alarm_actions       = [aws_sns_topic.alarm_topic.arn]
  ok_actions          = [aws_sns_topic.alarm_topic.arn]
  treat_missing_data  = "notBreaching"

  dimensions = {
    Route = each.key
  }

  tags = merge(local.common_resource_tags, {
    Name = "API Monitoring Alarms - ${var.app_env}"
  })
}

# Calls we make to an external system that failed on their side or never got
# an answer (5xx, timeout, network). Client errors are left to the dashboards.
resource "aws_cloudwatch_metric_alarm" "external_error_alarms" {
  for_each = toset(keys(local.app_external_operations))

  alarm_name          = "[${var.app_env}] External-Error-Alarm-${var.app}-${each.key}"
  comparison_operator = "GreaterThanThreshold"
  threshold           = local.external_error_threshold
  evaluation_periods  = 1
  datapoints_to_alarm = 1
  alarm_description   = "Calls from the ${var.app} API to ${each.key} hit more than ${local.external_error_threshold} server errors, timeouts or network errors in 5 minutes."
  alarm_actions       = [aws_sns_topic.alarm_topic.arn]
  ok_actions          = [aws_sns_topic.alarm_topic.arn]
  treat_missing_data  = "notBreaching"

  metric_query {
    id          = "upstream_errors"
    expression  = "SUM(FILL(METRICS(), 0))"
    label       = "${each.key} upstream errors"
    return_data = true
  }

  dynamic "metric_query" {
    for_each = local.external_alarm_error_types
    content {
      id = "m${metric_query.key}"
      metric {
        metric_name = "ExternalErrorCount"
        namespace   = local.app_namespace
        period      = local.period
        stat        = "Sum"
        dimensions = {
          Integration = each.key
          ErrorType   = metric_query.value
        }
      }
    }
  }

  tags = merge(local.common_resource_tags, {
    Name = "External Integration Alarms - ${var.app_env}"
  })
}

# SNS Topic for Alarms
resource "aws_kms_key" "alarm_topic_sns_key" {
  description             = "KMS key for SNS topic encryption"
  deletion_window_in_days = 7
  enable_key_rotation     = true
}

# Without this CloudWatch can't use the key, so alarm notifications are
# rejected at the KMS boundary and dropped without any error anywhere.
resource "aws_kms_key_policy" "alarm_topic_sns_key" {
  key_id = aws_kms_key.alarm_topic_sns_key.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "EnableIAMUserPermissions"
        Effect = "Allow"
        Principal = {
          AWS = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:root"
        }
        Action   = "kms:*"
        Resource = "*"
      },
      {
        Sid    = "AllowCloudWatchAlarmsToPublish"
        Effect = "Allow"
        Principal = {
          Service = "cloudwatch.amazonaws.com"
        }
        Action = [
          "kms:Decrypt",
          "kms:GenerateDataKey*",
        ]
        Resource = "*"
      },
    ]
  })
}

resource "aws_sns_topic" "alarm_topic" {
  name              = "${var.app_env}-api-monitoring-alarms"
  kms_master_key_id = aws_kms_key.alarm_topic_sns_key.arn

  tags = merge(local.common_resource_tags, {
    Name = "API Monitoring Alarms Topic - ${var.app_env}"
  })
}

resource "aws_sns_topic_subscription" "alarm_emails" {
  for_each = toset(local.alarm_alert_email_recipients)

  topic_arn = aws_sns_topic.alarm_topic.arn
  protocol  = "email"
  endpoint  = each.key
}

# These used to be created by both the public and admin stacks under the same
# names, so each apply overwrote the other's copy. They now live at new
# addresses, created only by the stack that owns them. Same names, so the new
# resources take over the existing objects. destroy = false makes each stack
# forget the old address without deleting anything.
# Delete these blocks once every environment has applied.
removed {
  from = aws_cloudwatch_dashboard.public_api_dashboard
  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_cloudwatch_dashboard.admin_api_dashboard
  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_cloudwatch_dashboard.sncsc_api_dashboard
  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_cloudwatch_metric_alarm.latency_alarms
  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_cloudwatch_metric_alarm.server_error_rate_alarm
  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_cloudwatch_metric_alarm.client_error_rate_alarm
  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_cloudwatch_metric_alarm.sncsc_latency_alarms
  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_cloudwatch_metric_alarm.sncsc_server_error_rate_alarm
  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_cloudwatch_metric_alarm.sncsc_client_error_rate_alarm
  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_cloudwatch_metric_alarm.integration_request_failure_alarm
  lifecycle {
    destroy = false
  }
}
