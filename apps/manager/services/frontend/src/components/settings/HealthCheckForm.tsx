import React, { useState, useEffect } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useStore } from "@nanostores/react";
import { healthChecksState, healthChecksActions } from "../../stores/health-checks";
import { healthCheckGroupsState, healthCheckGroupsActions } from "../../stores/health-check-groups";
import {
  HealthCheckSchema,
  SharedHealthStatusSchema,
  RuleStatusSchema,
  ConditionOperatorSchema,
  ConditionLogicSchema,
  RuleEvaluationSchema,
  MeasurementTypeSchema,
  RateUnitSchema,
} from "../../lib/schemas";
import { z } from "zod";
import type { HealthCheck } from "../../types";
import { FiSave, FiX, FiPlus, FiTrash2, FiInfo, FiAlertCircle, FiTag, FiFolder } from "react-icons/fi";
import logger from "../../lib/logger";

// Form data type - use any to avoid Zod input/output type mismatch with react-hook-form
type HealthCheckFormData = any;

// Function to create schema with current context for uniqueness validation
const createHealthCheckFormSchema = (existingHealthChecks: HealthCheck[], currentHealthCheckId?: string) => {
  return z.object({
    id: z
      .string()
      .regex(/^[a-zA-Z0-9_-]+$/, "ID must contain only letters, numbers, underscores, and hyphens")
      .min(1, "ID is required")
      .refine(
        (id) => {
          const isDuplicate = existingHealthChecks.some((hc) => hc.id === id && hc.id !== currentHealthCheckId);
          return !isDuplicate;
        },
        {
          message: "This ID is already in use. Please choose a different ID.",
        },
      ),
    prettyName: z.string().min(1, "Pretty name is required"),
    prettyDesc: z.string().min(1, "Description is required"),
    defaultStatus: SharedHealthStatusSchema.default("UNKNOWN"),
    ruleEvaluation: RuleEvaluationSchema.default("WORST"),
    rules: z
      .array(
        z.object({
          status: RuleStatusSchema,
          conditionLogic: ConditionLogicSchema.default("AND"),
          conditions: z
            .array(
              z.object({
                sensorId: z.string().min(1, "Sensor ID is required"),
                fieldId: z.string().min(1, "Field ID is required"),
                tagValues: z.record(z.string()).optional(),
                measurement: z
                  .object({
                    type: MeasurementTypeSchema,
                    windowSeconds: z.coerce
                      .number()
                      .int("Window must be a whole number of seconds")
                      .min(1, "Window must be at least 1 second"),
                    rateUnit: RateUnitSchema.optional(),
                  })
                  .optional(),
                operator: ConditionOperatorSchema,
                value: z.union([z.string(), z.number(), z.boolean()]),
              }),
            )
            .min(1, "At least one condition is required"),
        }),
      )
      .min(1, "At least one rule is required"),
  });
};

interface HealthCheckFormProps {
  healthCheck?: HealthCheck | null;
  selectedGroupId?: string;
  onClose: () => void;
}

interface ConditionItemProps {
  ruleIndex: number;
  conditionIndex: number;
  register: any;
  watch: any;
  setValue: any;
  errors: any;
  onRemove: () => void;
}

const ConditionItem: React.FC<ConditionItemProps> = ({
  ruleIndex,
  conditionIndex,
  register,
  watch,
  setValue,
  errors,
  onRemove,
}) => {
  const basePath = `rules.${ruleIndex}.conditions.${conditionIndex}`;
  const currentTagValues = watch(`${basePath}.tagValues`) || {};
  const initialPairs = Object.entries(currentTagValues).map(([id, value]) => ({ id, value: String(value) }));

  const [tagMatchingEnabled, setTagMatchingEnabled] = useState(initialPairs.length > 0);
  const [tagPairs, setTagPairs] = useState<Array<{ id: string; value: string }>>(initialPairs);
  const currentMeasurement = watch(`${basePath}.measurement`);
  const measurementType = currentMeasurement?.type || "LATEST_VALUE";

  useEffect(() => {
    const tagValues = tagPairs.reduce(
      (acc, pair) => {
        if (pair.id.trim() && pair.value.trim()) {
          acc[pair.id.trim()] = pair.value.trim();
        }
        return acc;
      },
      {} as Record<string, string>,
    );
    setValue(`${basePath}.tagValues`, Object.keys(tagValues).length > 0 ? tagValues : undefined);
  }, [tagPairs, setValue, basePath]);

  const conditionErrors = errors?.rules?.[ruleIndex]?.conditions?.[conditionIndex];
  const measurementErrors = conditionErrors?.measurement;

  const handleMeasurementTypeChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const nextType = event.target.value;
    if (nextType === "LATEST_VALUE") {
      setValue(`${basePath}.measurement`, undefined, { shouldDirty: true, shouldValidate: true });
      return;
    }

    const windowSeconds = Number(currentMeasurement?.windowSeconds) || 300;
    setValue(
      `${basePath}.measurement`,
      {
        type: nextType,
        windowSeconds,
        ...(nextType === "RATE_OF_CHANGE" ? { rateUnit: currentMeasurement?.rateUnit || "PER_SECOND" } : {}),
      },
      { shouldDirty: true, shouldValidate: true },
    );
  };

  return (
    <div className="p-3 bg-white dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-600">
      <div className="flex items-center justify-between mb-3">
        <h6 className="text-xs font-medium text-gray-700 dark:text-gray-300">Condition {conditionIndex + 1}</h6>
        <button
          type="button"
          onClick={onRemove}
          className="p-1 text-gray-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
        >
          <FiTrash2 className="w-3 h-3" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Sensor ID</label>
          <input
            {...register(`${basePath}.sensorId`)}
            type="text"
            className="w-full px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white text-sm"
            placeholder="sensor_id"
          />
          {conditionErrors?.sensorId && (
            <p className="text-red-600 dark:text-red-400 text-xs mt-1">{conditionErrors.sensorId.message}</p>
          )}
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Field ID</label>
          <input
            {...register(`${basePath}.fieldId`)}
            type="text"
            className="w-full px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white text-sm"
            placeholder="field_id"
          />
          {conditionErrors?.fieldId && (
            <p className="text-red-600 dark:text-red-400 text-xs mt-1">{conditionErrors.fieldId.message}</p>
          )}
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Operator</label>
          <select
            {...register(`${basePath}.operator`)}
            className="w-full px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white text-sm"
          >
            <option value="EqualTo">Equal To</option>
            <option value="NotEqualTo">Not Equal To</option>
            <option value="LessThan">Less Than</option>
            <option value="GreaterThan">Greater Than</option>
            <option value="LessThanOrEqual">Less Than or Equal</option>
            <option value="GreaterThanOrEqual">Greater Than or Equal</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Value</label>
          <input
            {...register(`${basePath}.value`)}
            type="text"
            className="w-full px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white text-sm"
            placeholder="Comparison value"
          />
          {conditionErrors?.value && (
            <p className="text-red-600 dark:text-red-400 text-xs mt-1">{conditionErrors.value.message}</p>
          )}
        </div>

        <div className="md:col-span-2">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Measurement</label>
              <select
                value={measurementType}
                onChange={handleMeasurementTypeChange}
                className="w-full px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white text-sm"
              >
                <option value="LATEST_VALUE">Latest value</option>
                <option value="ROLLING_AVERAGE">Rolling average</option>
                <option value="MIN">Minimum</option>
                <option value="MAX">Maximum</option>
                <option value="DELTA">Delta</option>
                <option value="RATE_OF_CHANGE">Rate of change</option>
                <option value="COUNT">Sample count</option>
              </select>
            </div>

            {measurementType !== "LATEST_VALUE" && (
              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Window (seconds)
                </label>
                <input
                  {...register(`${basePath}.measurement.windowSeconds`, { valueAsNumber: true })}
                  type="number"
                  min="1"
                  className="w-full px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white text-sm"
                />
                {measurementErrors?.windowSeconds && (
                  <p className="text-red-600 dark:text-red-400 text-xs mt-1">
                    {measurementErrors.windowSeconds.message}
                  </p>
                )}
              </div>
            )}

            {measurementType === "RATE_OF_CHANGE" && (
              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Rate Unit</label>
                <select
                  {...register(`${basePath}.measurement.rateUnit`)}
                  className="w-full px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white text-sm"
                >
                  <option value="PER_SECOND">Per second</option>
                  <option value="PER_MINUTE">Per minute</option>
                  <option value="PER_HOUR">Per hour</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Tag Matching */}
        <div className="md:col-span-2">
          <div className="flex items-center space-x-2 mb-2">
            <input
              type="checkbox"
              id={`tagMatching-${ruleIndex}-${conditionIndex}`}
              checked={tagMatchingEnabled}
              onChange={(e) => {
                setTagMatchingEnabled(e.target.checked);
                if (!e.target.checked) {
                  setTagPairs([]);
                  setValue(`${basePath}.tagValues`, undefined);
                }
              }}
              className="w-3 h-3 text-blue-600 rounded focus:ring-blue-500"
            />
            <label
              htmlFor={`tagMatching-${ruleIndex}-${conditionIndex}`}
              className="flex items-center text-xs font-medium text-gray-700 dark:text-gray-300"
            >
              <FiTag className="w-3 h-3 mr-1" />
              Tag Matching
            </label>
          </div>
          {tagMatchingEnabled && (
            <div className="space-y-2">
              {tagPairs.map((pair, pairIndex) => (
                <div key={pairIndex} className="flex items-center space-x-1">
                  <input
                    type="text"
                    value={pair.id}
                    onChange={(e) => {
                      const newPairs = [...tagPairs];
                      newPairs[pairIndex].id = e.target.value;
                      setTagPairs(newPairs);
                    }}
                    placeholder="tag_id"
                    className="flex-1 px-2 py-1 border border-gray-300 dark:border-gray-500 rounded text-xs dark:bg-gray-700 dark:text-white"
                  />
                  <span className="text-xs text-gray-400">=</span>
                  <input
                    type="text"
                    value={pair.value}
                    onChange={(e) => {
                      const newPairs = [...tagPairs];
                      newPairs[pairIndex].value = e.target.value;
                      setTagPairs(newPairs);
                    }}
                    placeholder="tag_value"
                    className="flex-1 px-2 py-1 border border-gray-300 dark:border-gray-500 rounded text-xs dark:bg-gray-700 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setTagPairs(tagPairs.filter((_, i) => i !== pairIndex))}
                    className="text-red-600 hover:text-red-700"
                  >
                    <FiX className="w-3 h-3" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setTagPairs([...tagPairs, { id: "", value: "" }])}
                className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700"
              >
                + Add Tag
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const HealthCheckForm: React.FC<HealthCheckFormProps> = ({ healthCheck, selectedGroupId, onClose }) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { healthChecks } = useStore(healthChecksState);
  const { groups } = useStore(healthCheckGroupsState);

  const formSchema = createHealthCheckFormSchema(healthChecks, healthCheck?.id);

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<HealthCheckFormData>({
    resolver: zodResolver(formSchema),
    mode: "onChange",
    defaultValues: healthCheck
      ? {
          id: healthCheck.id,
          prettyName: healthCheck.prettyName,
          prettyDesc: healthCheck.prettyDesc,
          defaultStatus: healthCheck.defaultStatus || "UNKNOWN",
          ruleEvaluation: healthCheck.ruleEvaluation || "WORST",
          rules: healthCheck.rules || [
            {
              status: "HEALTHY" as const,
              conditionLogic: "AND" as const,
              conditions: [{ sensorId: "", fieldId: "", operator: "EqualTo" as const, value: "" }],
            },
          ],
        }
      : {
          id: "",
          prettyName: "",
          prettyDesc: "",
          defaultStatus: "UNKNOWN" as const,
          ruleEvaluation: "WORST" as const,
          rules: [
            {
              status: "HEALTHY" as const,
              conditionLogic: "AND" as const,
              conditions: [{ sensorId: "", fieldId: "", operator: "EqualTo" as const, value: "" }],
            },
          ],
        },
  });

  const {
    fields: ruleFields,
    append: appendRule,
    remove: removeRule,
  } = useFieldArray({
    control,
    name: "rules",
  });

  const onSubmit = async (data: HealthCheckFormData) => {
    setIsSubmitting(true);
    try {
      if (healthCheck) {
        await healthChecksActions.updateHealthCheck(healthCheck.id, data);
      } else {
        await healthChecksActions.createHealthCheck(data);
        if (selectedGroupId) {
          try {
            await healthCheckGroupsActions.assignHealthCheck(selectedGroupId, data.id);
          } catch (assignError) {
            alert(
              `Health check created but failed to assign to group: ${assignError instanceof Error ? assignError.message : "Unknown error"}`,
            );
          }
        }
      }
      onClose();
    } catch (error) {
      alert(error instanceof Error ? error.message : "Failed to save health check");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {/* Basic Information */}
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
        <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Basic Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">ID</label>
            <input
              {...register("id")}
              type="text"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
              placeholder="health_check_id"
            />
            {errors.id && <p className="text-red-600 dark:text-red-400 text-sm mt-1">{String(errors.id.message)}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Default Status</label>
            <select
              {...register("defaultStatus")}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            >
              <option value="UNKNOWN">Unknown</option>
              <option value="HEALTHY">Healthy</option>
              <option value="DEGRADED">Degraded</option>
              <option value="WARNING">Warning</option>
              <option value="CRITICAL">Critical</option>
            </select>
          </div>
        </div>

        <div className="mt-4">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Pretty Name</label>
          <input
            {...register("prettyName")}
            type="text"
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            placeholder="Display name for the health check"
          />
          {errors.prettyName && (
            <p className="text-red-600 dark:text-red-400 text-sm mt-1">{String(errors.prettyName.message)}</p>
          )}
        </div>

        <div className="mt-4">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Description</label>
          <textarea
            {...register("prettyDesc")}
            rows={3}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            placeholder="Detailed description of what this health check monitors"
          />
          {errors.prettyDesc && (
            <p className="text-red-600 dark:text-red-400 text-sm mt-1">{String(errors.prettyDesc.message)}</p>
          )}
        </div>

        <div className="mt-4">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Rule Evaluation Mode
          </label>
          <select
            {...register("ruleEvaluation")}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
          >
            <option value="WORST">Worst (most severe matching status wins)</option>
            <option value="FIRST_MATCH">First Match (first matching rule wins)</option>
          </select>
        </div>
      </div>

      {/* Rules */}
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
        <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Rules</h3>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
          Define rules that map sensor conditions to health statuses.
        </p>

        {errors.rules && typeof errors.rules.message === "string" && (
          <p className="text-red-600 dark:text-red-400 text-sm mb-4">{errors.rules.message}</p>
        )}

        <div className="space-y-4">
          {ruleFields.map((ruleField, ruleIndex) => (
            <RuleItem
              key={ruleField.id}
              ruleIndex={ruleIndex}
              register={register}
              control={control}
              watch={watch}
              setValue={setValue}
              errors={errors}
              onRemove={() => removeRule(ruleIndex)}
              canRemove={ruleFields.length > 1}
            />
          ))}
        </div>

        <div className="flex justify-center mt-4">
          <button
            type="button"
            onClick={() =>
              appendRule({
                status: "HEALTHY" as const,
                conditionLogic: "AND" as const,
                conditions: [{ sensorId: "", fieldId: "", operator: "EqualTo" as const, value: "" }],
              })
            }
            className="inline-flex items-center px-4 py-2 text-sm font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors"
          >
            <FiPlus className="w-4 h-4 mr-2" />
            Add Rule
          </button>
        </div>
      </div>

      {/* Form Actions */}
      <div className="flex items-center justify-end space-x-3 pt-6 border-t border-gray-200 dark:border-gray-700">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <FiSave className="w-4 h-4 mr-2" />
          {isSubmitting ? "Saving..." : healthCheck ? "Update Health Check" : "Create Health Check"}
        </button>
      </div>
    </form>
  );
};

interface RuleItemProps {
  ruleIndex: number;
  register: any;
  control: any;
  watch: any;
  setValue: any;
  errors: any;
  onRemove: () => void;
  canRemove: boolean;
}

const RuleItem: React.FC<RuleItemProps> = ({
  ruleIndex,
  register,
  control,
  watch,
  setValue,
  errors,
  onRemove,
  canRemove,
}) => {
  const {
    fields: conditionFields,
    append: appendCondition,
    remove: removeCondition,
  } = useFieldArray({
    control,
    name: `rules.${ruleIndex}.conditions`,
  });

  return (
    <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600">
      <div className="flex items-center justify-between mb-4">
        <h4 className="text-sm font-medium text-gray-900 dark:text-white">Rule {ruleIndex + 1}</h4>
        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="p-1 text-gray-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
          >
            <FiTrash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Target Status</label>
          <select
            {...register(`rules.${ruleIndex}.status`)}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-600 dark:text-white text-sm"
          >
            <option value="HEALTHY">Healthy</option>
            <option value="DEGRADED">Degraded</option>
            <option value="WARNING">Warning</option>
            <option value="CRITICAL">Critical</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Condition Logic</label>
          <select
            {...register(`rules.${ruleIndex}.conditionLogic`)}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-600 dark:text-white text-sm"
          >
            <option value="AND">AND (all conditions must match)</option>
            <option value="OR">OR (any condition must match)</option>
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <h5 className="text-xs font-medium text-gray-600 dark:text-gray-400 uppercase">Conditions</h5>
        {conditionFields.map((condField, condIndex) => (
          <ConditionItem
            key={condField.id}
            ruleIndex={ruleIndex}
            conditionIndex={condIndex}
            register={register}
            watch={watch}
            setValue={setValue}
            errors={errors}
            onRemove={() => removeCondition(condIndex)}
          />
        ))}
        <button
          type="button"
          onClick={() => appendCondition({ sensorId: "", fieldId: "", operator: "EqualTo" as const, value: "" })}
          className="inline-flex items-center px-3 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors"
        >
          <FiPlus className="w-3 h-3 mr-1" />
          Add Condition
        </button>
      </div>
    </div>
  );
};

export default HealthCheckForm;
