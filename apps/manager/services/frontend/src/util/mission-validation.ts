import type { Mission } from "../types";

export interface ValidationResult {
  success: boolean;
  errors?: string[];
  warnings?: string[];
  info?: string[];
}

/**
 * Validates a mission configuration and returns errors, warnings, and info messages
 * @param mission The mission to validate
 * @returns ValidationResult object with success status and message arrays
 */
export function validateMission(mission: Mission): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const info: string[] = [];

  // Basic mission validation
  if (!mission.id || mission.id.trim().length === 0) {
    errors.push("Mission ID is required");
  } else if (!/^[a-zA-Z0-9_-]+$/.test(mission.id)) {
    errors.push("Mission ID can only contain letters, numbers, underscores, and hyphens");
  }

  if (!mission.name || mission.name.trim().length === 0) {
    errors.push("Mission name is required");
  }

  if (!mission.description || mission.description.trim().length === 0) {
    warnings.push("Mission description is recommended for better documentation");
  }

  // Server validation
  if (!mission.servers || mission.servers.length === 0) {
    errors.push("At least one server must be configured");
  } else {
    const serverNames = new Set<string>();

    mission.servers.forEach((server, serverIndex) => {
      const serverPrefix = `Server "${server.name || `#${serverIndex + 1}`}"`;

      // Server basic validation
      if (!server.name || server.name.trim().length === 0) {
        errors.push(`${serverPrefix}: Server name is required`);
      } else if (serverNames.has(server.name)) {
        errors.push(`${serverPrefix}: Duplicate server name "${server.name}"`);
      } else {
        serverNames.add(server.name);
      }

      if (!server.url || server.url.trim().length === 0) {
        errors.push(`${serverPrefix}: Server URL is required`);
      } else {
        try {
          new URL(server.url);
        } catch {
          errors.push(`${serverPrefix}: Invalid server URL format`);
        }
      }

      if (!server.port || server.port < 1 || server.port > 65535) {
        errors.push(`${serverPrefix}: Valid port number (1-65535) is required`);
      }

      // Publisher validation
      if (!server.publishers || server.publishers.length === 0) {
        warnings.push(`${serverPrefix}: No publishers configured`);
      } else {
        const publisherNames = new Set<string>();

        server.publishers.forEach((publisher, publisherIndex) => {
          const publisherPrefix = `${serverPrefix} > Publisher "${publisher.name || `#${publisherIndex + 1}`}"`;

          if (!publisher.name || publisher.name.trim().length === 0) {
            errors.push(`${publisherPrefix}: Publisher name is required`);
          } else if (publisherNames.has(publisher.name)) {
            errors.push(`${publisherPrefix}: Duplicate publisher name "${publisher.name}" within server`);
          } else {
            publisherNames.add(publisher.name);
          }

          // Check publisher authentication requirements
          if (server.allowUnauthenticatedPublishers === false) {
            // Server explicitly requires authenticated publishers
            if (!publisher.publicKey || publisher.publicKey.trim().length === 0) {
              errors.push(
                `${publisherPrefix}: Publisher must have a public key defined when server "${server.name}" has allowUnauthenticatedPublishers set to false`,
              );
            }
          }

          // Sensor validation
          if (!publisher.sensors || publisher.sensors.length === 0) {
            warnings.push(`${publisherPrefix}: No sensors configured`);
          } else {
            const sensorIds = new Set<string>();

            publisher.sensors.forEach((sensor, sensorIndex) => {
              const sensorPrefix = `${publisherPrefix} > Sensor "${sensor.id || `#${sensorIndex + 1}`}"`;

              if (!sensor.id || sensor.id.trim().length === 0) {
                errors.push(`${sensorPrefix}: Sensor ID is required`);
              } else if (!/^[a-zA-Z0-9_-]+$/.test(sensor.id)) {
                errors.push(`${sensorPrefix}: Sensor ID can only contain letters, numbers, underscores, and hyphens`);
              } else if (sensorIds.has(sensor.id)) {
                errors.push(`${sensorPrefix}: Duplicate sensor ID "${sensor.id}" within publisher`);
              } else {
                sensorIds.add(sensor.id);
              }

              if (!sensor.description || sensor.description.trim().length === 0) {
                warnings.push(`${sensorPrefix}: Sensor description is recommended`);
              }

              // Field validation
              if (!sensor.fields || sensor.fields.length === 0) {
                warnings.push(`${sensorPrefix}: No fields configured`);
              } else {
                const fieldIds = new Set<string>();

                sensor.fields.forEach((field, fieldIndex) => {
                  const fieldPrefix = `${sensorPrefix} > Field "${field.id || `#${fieldIndex + 1}`}"`;

                  if (!field.id || field.id.trim().length === 0) {
                    errors.push(`${fieldPrefix}: Field ID is required`);
                  } else if (!/^[a-zA-Z0-9_-]+$/.test(field.id)) {
                    errors.push(`${fieldPrefix}: Field ID can only contain letters, numbers, underscores, and hyphens`);
                  } else if (fieldIds.has(field.id)) {
                    errors.push(`${fieldPrefix}: Duplicate field ID "${field.id}" within sensor`);
                  } else {
                    fieldIds.add(field.id);
                  }

                  if (!field.description || field.description.trim().length === 0) {
                    warnings.push(`${fieldPrefix}: Field description is recommended`);
                  }

                  if (!field.type || !["STRING", "INT", "FLOAT", "BOOL"].includes(field.type)) {
                    errors.push(`${fieldPrefix}: Valid field type (STRING, INT, FLOAT, BOOL) is required`);
                  }
                });
              }

              // Tag validation
              if (!sensor.tags || sensor.tags.length === 0) {
                info.push(`${sensorPrefix}: Consider adding tags for better data organization`);
              } else {
                const tagIds = new Set<string>();

                sensor.tags.forEach((tag, tagIndex) => {
                  const tagPrefix = `${sensorPrefix} > Tag "${tag.id || `#${tagIndex + 1}`}"`;

                  if (!tag.id || tag.id.trim().length === 0) {
                    errors.push(`${tagPrefix}: Tag ID is required`);
                  } else if (!/^[a-zA-Z0-9_-]+$/.test(tag.id)) {
                    errors.push(`${tagPrefix}: Tag ID can only contain letters, numbers, underscores, and hyphens`);
                  } else if (tagIds.has(tag.id)) {
                    errors.push(`${tagPrefix}: Duplicate tag ID "${tag.id}" within sensor`);
                  } else {
                    tagIds.add(tag.id);
                  }

                  if (!tag.description || tag.description.trim().length === 0) {
                    warnings.push(`${tagPrefix}: Tag description is recommended`);
                  }

                  if (!tag.values || tag.values.length === 0) {
                    warnings.push(`${tagPrefix}: At least one tag value should be defined`);
                  } else {
                    const uniqueValues = new Set(tag.values);
                    if (uniqueValues.size !== tag.values.length) {
                      warnings.push(`${tagPrefix}: Duplicate tag values detected`);
                    }
                  }
                });
              }
            });
          }
        });
      }

      // Health check validation
      if (server.healthChecks && server.healthChecks.length > 0) {
        const healthCheckIds = new Set<string>();
        const duplicateHealthChecks: string[] = [];

        server.healthChecks.forEach((healthCheck) => {
          if (healthCheckIds.has(healthCheck.id)) {
            duplicateHealthChecks.push(healthCheck.id);
          } else {
            healthCheckIds.add(healthCheck.id);
          }
        });

        if (duplicateHealthChecks.length > 0) {
          warnings.push(`${serverPrefix}: Duplicate health checks detected: ${duplicateHealthChecks.join(", ")}`);
        }

        // Advanced health check validation - sensor/field/tag reference validation
        if (server.publishers && server.publishers.length > 0) {
          // Build lookup maps for efficient validation
          const sensorMap = new Map<string, any>(); // sensorId -> Sensor object
          const fieldMap = new Map<string, Set<string>>(); // sensorId -> Set<fieldId>
          const tagMap = new Map<string, Set<string>>(); // sensorId -> Set<tagId>
          const tagValueMap = new Map<string, Map<string, Set<string>>>(); // sensorId -> tagId -> Set<values>

          // Populate lookup maps from all publishers on this server
          server.publishers.forEach((publisher) => {
            if (publisher.sensors) {
              publisher.sensors.forEach((sensor) => {
                sensorMap.set(sensor.id, sensor);

                // Build field map
                if (sensor.fields) {
                  const fieldSet = fieldMap.get(sensor.id) || new Set<string>();
                  sensor.fields.forEach((field) => fieldSet.add(field.id));
                  fieldMap.set(sensor.id, fieldSet);
                }

                // Build tag map and tag value map
                if (sensor.tags) {
                  const tagSet = tagMap.get(sensor.id) || new Set<string>();
                  let sensorTagValueMap = tagValueMap.get(sensor.id);
                  if (!sensorTagValueMap) {
                    sensorTagValueMap = new Map<string, Set<string>>();
                    tagValueMap.set(sensor.id, sensorTagValueMap);
                  }

                  sensor.tags.forEach((tag) => {
                    tagSet.add(tag.id);
                    const valueSet = new Set(tag.values || []);
                    sensorTagValueMap.set(tag.id, valueSet);
                  });
                  tagMap.set(sensor.id, tagSet);
                }
              });
            }
          });

          // Track which sensor elements are actually used by health checks
          const usedFields = new Set<string>(); // "sensorId:fieldId"
          const usedTags = new Set<string>(); // "sensorId:tagId"

          // Validate each health check
          server.healthChecks.forEach((healthCheck) => {
            // TODO: Add validation for AS_REPORTED scoring method once it's fully implemented
            // Currently only validating RULE_BASED health checks
            if (healthCheck.rules && healthCheck.rules.length > 0) {
              healthCheck.rules.forEach((rule: any) => {
                if (!rule.conditions) return;
                rule.conditions.forEach((condition: any) => {
                  const { sensorId, fieldId, tagValues } = condition;

                  // Error: Health check references non-existent sensor ID
                  if (!sensorMap.has(sensorId)) {
                    errors.push(
                      `${serverPrefix}: Health check "${healthCheck.prettyName}" references non-existent sensor "${sensorId}"`,
                    );
                    return; // Skip further validation for this criteria
                  }

                  // Error: Health check references non-existent field ID for the sensor
                  const sensorFields = fieldMap.get(sensorId);
                  if (!sensorFields || !sensorFields.has(fieldId)) {
                    errors.push(
                      `${serverPrefix}: Health check "${healthCheck.prettyName}" references non-existent field "${fieldId}" for sensor "${sensorId}"`,
                    );
                  } else {
                    // Track that this field is used
                    usedFields.add(`${sensorId}:${fieldId}`);
                  }

                  // Validate tag references if present
                  if (tagValues) {
                    const sensorTags = tagMap.get(sensorId);
                    const sensorTagValues = tagValueMap.get(sensorId);

                    Object.entries(tagValues).forEach(([tagId, tagValue]) => {
                      // Error: Health check references non-existent tag ID for the sensor
                      if (!sensorTags || !sensorTags.has(tagId)) {
                        errors.push(
                          `${serverPrefix}: Health check "${healthCheck.prettyName}" references non-existent tag "${tagId}" for sensor "${sensorId}"`,
                        );
                      } else {
                        // Track that this tag is used
                        usedTags.add(`${sensorId}:${tagId}`);

                        // Error: Health check references invalid tag value
                        const validValues = sensorTagValues?.get(tagId);
                        if (validValues && !validValues.has(tagValue as string)) {
                          const validValuesList = Array.from(validValues).join(", ");
                          errors.push(
                            `${serverPrefix}: Health check "${healthCheck.prettyName}" references invalid tag value "${tagValue}" for tag "${tagId}" in sensor "${sensorId}". Valid values: ${validValuesList}`,
                          );
                        }
                      }
                    });
                  }
                });
              });
            }
          });

          // Warning: Unused field IDs
          fieldMap.forEach((fieldSet, sensorId) => {
            fieldSet.forEach((fieldId) => {
              const fieldKey = `${sensorId}:${fieldId}`;
              if (!usedFields.has(fieldKey)) {
                warnings.push(
                  `${serverPrefix}: Field "${fieldId}" in sensor "${sensorId}" is not referenced by any health checks`,
                );
              }
            });
          });

          // Warning: Unused tag IDs
          tagMap.forEach((tagSet, sensorId) => {
            tagSet.forEach((tagId) => {
              const tagKey = `${sensorId}:${tagId}`;
              if (!usedTags.has(tagKey)) {
                warnings.push(
                  `${serverPrefix}: Tag "${tagId}" in sensor "${sensorId}" is not referenced by any health checks`,
                );
              }
            });
          });
        }
      }
    });
  }

  // Dashboard validation
  if (!mission.dashboards || mission.dashboards.length === 0) {
    info.push("Consider creating dashboards to visualize your mission data");
  } else {
    const dashboardNames = new Set<string>();

    mission.dashboards.forEach((dashboard, dashboardIndex) => {
      const dashboardPrefix = `Dashboard "${dashboard.name || `#${dashboardIndex + 1}`}"`;

      if (!dashboard.name || dashboard.name.trim().length === 0) {
        errors.push(`${dashboardPrefix}: Dashboard name is required`);
      } else if (dashboardNames.has(dashboard.name)) {
        errors.push(`${dashboardPrefix}: Duplicate dashboard name "${dashboard.name}"`);
      } else {
        dashboardNames.add(dashboard.name);
      }

      // Require at least one health check per dashboard
      if (!dashboard.healthCheckIds || dashboard.healthCheckIds.length === 0) {
        errors.push(`${dashboardPrefix}: Dashboard must have at least one health check`);
      } else {
        // Validate each health check reference
        dashboard.healthCheckIds.forEach((ref, refIndex) => {
          const { serverId, healthCheckId } = ref;

          // Find the server
          const server = mission.servers?.find((s) => s.id === serverId);
          if (!server) {
            errors.push(
              `${dashboardPrefix}: Health check #${refIndex + 1} references non-existent server "${serverId}"`,
            );
          } else {
            // Verify health check exists in that server
            const healthCheck = server.healthChecks?.find((hc) => hc.id === healthCheckId);
            if (!healthCheck) {
              errors.push(
                `${dashboardPrefix}: Health check #${
                  refIndex + 1
                } references non-existent health check "${healthCheckId}" on server "${server.name}"`,
              );
            }
          }
        });
      }
    });
  }

  // Cross-server health check analysis
  if (mission.servers && mission.servers.length > 1) {
    const allHealthCheckIds = new Set<string>();
    const duplicateAcrossServers: string[] = [];

    mission.servers.forEach((server) => {
      if (server.healthChecks) {
        server.healthChecks.forEach((healthCheck) => {
          if (allHealthCheckIds.has(healthCheck.id)) {
            duplicateAcrossServers.push(healthCheck.id);
          } else {
            allHealthCheckIds.add(healthCheck.id);
          }
        });
      }
    });

    if (duplicateAcrossServers.length > 0) {
      warnings.push(`Health checks used across multiple servers: ${duplicateAcrossServers.join(", ")}`);
    }
  }

  // Performance and optimization suggestions
  const totalSensors =
    mission.servers?.reduce(
      (total, server) =>
        total +
        (server.publishers?.reduce((pubTotal, publisher) => pubTotal + (publisher.sensors?.length || 0), 0) || 0),
      0,
    ) || 0;

  if (totalSensors > 100) {
    info.push(
      `Large mission detected (${totalSensors} sensors). Consider organizing into multiple missions for better performance`,
    );
  }

  const totalFields =
    mission.servers?.reduce(
      (total, server) =>
        total +
        (server.publishers?.reduce(
          (pubTotal, publisher) =>
            pubTotal +
            (publisher.sensors?.reduce((sensorTotal, sensor) => sensorTotal + (sensor.fields?.length || 0), 0) || 0),
          0,
        ) || 0),
      0,
    ) || 0;

  if (totalFields > 500) {
    info.push(
      `High field count detected (${totalFields} fields). Monitor system performance and consider field optimization`,
    );
  }

  // Success determination
  const success = errors.length === 0;

  const result: ValidationResult = { success };

  if (errors.length > 0) {
    result.errors = errors;
  }

  if (warnings.length > 0) {
    result.warnings = warnings;
  }

  if (info.length > 0) {
    result.info = info;
  }

  return result;
}
