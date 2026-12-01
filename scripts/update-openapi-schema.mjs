import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  legacyModelKeys,
  musicActions,
  musicStemTypes,
  publicModels,
  retiredModelKeys,
} from "./openapi-model-manifest.mjs";

const openapiPath = fileURLToPath(
  new URL("../api-reference/openapi.json", import.meta.url),
);

const api = JSON.parse(await readFile(openapiPath, "utf8"));

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const jsonContent = (schema) => ({
  "application/json": { schema },
});
const publicUrl = {
  type: "string",
  format: "uri",
  pattern: "^https?://",
  description: "Publicly reachable HTTP(S) URL.",
};
const publicUrls = (maxItems, minItems) => ({
  type: "array",
  ...(minItems ? { minItems } : {}),
  maxItems,
  items: publicUrl,
});
const byteLimitedPrompt = (maxBytes) => ({
  type: "string",
  minLength: 1,
  description: `Required prompt. The gateway enforces a ${maxBytes}-byte UTF-8 limit.`,
  "x-wizzx-maxBytes": maxBytes,
});
const enumString = (values, extra = {}) => ({
  type: "string",
  enum: values,
  ...extra,
});
const hasProperty = (name) => ({
  required: [name],
  properties: { [name]: {} },
});
const hasAnyProperty = (names) => ({
  anyOf: names.map((name) => hasProperty(name)),
});
const forbidProperties = (names) => ({
  not: hasAnyProperty(names),
});
const disallowPropertyGroupsTogether = (left, right) => ({
  not: {
    allOf: [hasAnyProperty(left), hasAnyProperty(right)],
  },
});

const imageRatios = [
  "1:1",
  "9:16",
  "16:9",
  "3:4",
  "4:3",
  "3:2",
  "2:3",
  "5:4",
  "4:5",
  "21:9",
  "auto",
];
const nanoBanana2Ratios = [
  "1:1",
  "1:4",
  "1:8",
  "2:3",
  "3:2",
  "3:4",
  "4:1",
  "4:3",
  "4:5",
  "5:4",
  "8:1",
  "9:16",
  "16:9",
  "21:9",
  "auto",
];
const seedanceRatios = [
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
  "21:9",
  "adaptive",
];

api.info = {
  ...api.info,
  version: "1.4.0",
  license: {
    name: "MIT",
    url: "https://github.com/tonyljx/documentation/blob/main/LICENSE",
  },
  description:
    "Wizzx asynchronous image, video, and audio generation API. " +
    "Model keys are placed in the submit URL. Submit returns a Wizzx task_id; " +
    "poll that ID through GET /api/v1/task/{task_id} or POST /api/v1/task/status. " +
    "Pass an optional Idempotency-Key header on paid submissions to prevent duplicate billing. " +
    "Authentication uses a Wizzx API key in the Authorization: Bearer <key> header.",
};
api.servers = [
  {
    url: "https://api.wizzx.ai",
    description: "Production API",
  },
];

api.tags = [
  { name: "Discovery", description: "Public model and pricing discovery." },
  { name: "Credits", description: "Authenticated credit balance." },
  { name: "Image generation", description: "Asynchronous image tasks." },
  { name: "Video generation", description: "Asynchronous video tasks." },
  {
    name: "Audio generation",
    description: "Asynchronous music and audio tasks.",
  },
  { name: "Tasks", description: "Asynchronous task status." },
  {
    name: "Legacy models",
    description:
      "Compatibility-only models hidden from /pricing. Do not select these automatically.",
  },
];

api.components ??= {};
api.components.securitySchemes = {
  bearerAuth: {
    type: "http",
    scheme: "bearer",
    description: "Wizzx API key. This is not a JWT.",
  },
};
api.components.schemas ??= {};

Object.assign(api.components.schemas, {
  ErrorDetail: {
    type: "object",
    required: ["message", "type", "param", "code"],
    properties: {
      message: { type: "string" },
      type: {
        type: "string",
        enum: [
          "invalid_request_error",
          "authentication_error",
          "insufficient_quota",
          "permission_denied",
          "not_found_error",
          "conflict_error",
          "unprocessable_entity_error",
          "rate_limit_error",
          "server_error",
          "service_unavailable",
        ],
      },
      param: { type: "string", nullable: true },
      code: { type: "string" },
    },
  },
  ErrorResponse: {
    type: "object",
    required: ["error"],
    properties: {
      error: ref("ErrorDetail"),
      request_id: { type: "string", format: "uuid" },
      retry_after: {
        type: "integer",
        format: "int64",
        minimum: 0,
        description: "Retry delay in seconds. Present for rate-limit errors.",
      },
      balance: {
        type: "integer",
        minimum: 0,
        description: "Current credit balance. Present on 402 insufficient_credits.",
      },
      required: {
        type: "integer",
        minimum: 0,
        description: "Credits required by the rejected request. Present on 402 insufficient_credits.",
      },
      shortfall: {
        type: "integer",
        minimum: 0,
        description: "Additional credits needed (required - balance). Present on 402 insufficient_credits.",
      },
      billing_url: {
        type: "string",
        format: "uri",
        description: "Direct top-up URL. Present on 402 insufficient_credits.",
      },
    },
  },
  TaskSubmitData: {
    type: "object",
    required: ["task_id", "model_key", "credits_deducted"],
    properties: {
      task_id: {
        type: "string",
        format: "uuid",
        description: "Wizzx task ID used for status polling.",
      },
      model_key: { type: "string" },
      action: {
        type: "string",
        description:
          "Music action. Returned only by POST /api/v1/music/{action}.",
      },
      credits_deducted: {
        type: "integer",
        minimum: 0,
        description: "Credits reserved when the task is accepted.",
      },
    },
  },
  TaskSubmitResponse: {
    type: "object",
    required: ["code", "message", "data", "request_id"],
    properties: {
      code: { type: "integer", enum: [0] },
      message: { type: "string", example: "success" },
      data: ref("TaskSubmitData"),
      request_id: { type: "string", format: "uuid" },
    },
  },
  TaskStatusRequest: {
    type: "object",
    additionalProperties: false,
    required: ["task_id"],
    properties: {
      task_id: {
        type: "string",
        format: "uuid",
        description: "Wizzx task ID returned by submit.",
      },
    },
  },
  TaskStatusData: {
    type: "object",
    required: ["task_id", "status", "result_urls", "error", "credits_deducted"],
    properties: {
      task_id: { type: "string", format: "uuid" },
      status: {
        type: "string",
        enum: [
          "PENDING",
          "QUEUED",
          "PROCESSING",
          "REVIEW_REQUIRED",
          "SUCCEEDED",
          "FAILED",
        ],
        description:
          "DISPATCHING is internal and is returned to clients as PROCESSING.",
      },
      result_urls: {
        type: "array",
        nullable: true,
        items: { type: "string", format: "uri" },
        description:
          "Result media URLs. For music tasks: every track audio_url, then download files, then the music video. Text and analysis results (lyrics, BPM, MIDI, persona, model) have no URL; read result instead.",
      },
      error: { type: "string" },
      credits_deducted: {
        type: "integer",
        minimum: 0,
        description: "Reserved or finally settled credits for this task.",
      },
      result: ref("MusicTaskResult"),
    },
  },
  TaskStatusResponse: {
    type: "object",
    required: ["code", "message", "data", "request_id"],
    properties: {
      code: { type: "integer", enum: [0] },
      message: { type: "string", example: "success" },
      data: ref("TaskStatusData"),
      request_id: { type: "string", format: "uuid" },
    },
  },
  PricingTier: {
    type: "object",
    required: ["label", "credits"],
    properties: {
      label: { type: "string" },
      credits: { type: "integer", minimum: 0 },
      params: {
        type: "object",
        additionalProperties: true,
        description: "Request parameters that select this pricing tier.",
      },
    },
  },
  ModelPricing: {
    type: "object",
    required: ["model_key", "name", "provider", "category", "unit", "tiers"],
    properties: {
      model_key: { type: "string" },
      name: { type: "string" },
      provider: { type: "string" },
      category: enumString(["image", "video", "sound"]),
      unit: enumString([
        "per-image",
        "per-second",
        "per-request",
        "per-megapixel",
        "per-1000-chars",
      ]),
      tiers: { type: "array", items: ref("PricingTier") },
      note: { type: "string" },
    },
  },
  PricingData: {
    type: "object",
    required: ["credit_to_usd", "count", "models"],
    properties: {
      credit_to_usd: { type: "number", format: "double", example: 0.001 },
      count: { type: "integer", minimum: 0 },
      models: { type: "array", items: ref("ModelPricing") },
    },
  },
  PricingResponse: {
    type: "object",
    required: ["code", "message", "data", "request_id"],
    properties: {
      code: { type: "integer", enum: [0] },
      message: { type: "string", example: "success" },
      data: ref("PricingData"),
      request_id: { type: "string", format: "uuid" },
    },
  },
  CreditBalanceData: {
    type: "object",
    required: ["balance"],
    properties: {
      balance: { type: "integer", minimum: 0 },
      free_credits: { type: "integer", minimum: 0 },
      paid_credits: { type: "integer", minimum: 0 },
      usd_equivalent: { type: "number", format: "double", minimum: 0 },
    },
  },
  OpenAIModelListData: {
    type: "object",
    required: ["object", "count", "credit_to_usd", "models"],
    properties: {
      object: { type: "string", enum: ["list"] },
      locale: enumString(["en", "zh"]),
      count: { type: "integer", minimum: 0 },
      credit_to_usd: { type: "number", format: "double", example: 0.001 },
      models: { type: "array", items: ref("ModelPricing") },
    },
  },
  OpenAIModelListResponse: {
    type: "object",
    required: ["code", "message", "data", "request_id"],
    properties: {
      code: { type: "integer", enum: [0] },
      message: { type: "string", example: "success" },
      data: ref("OpenAIModelListData"),
      request_id: { type: "string", format: "uuid" },
    },
  },
  ModelMetricItem: {
    type: "object",
    required: ["model_key", "sufficient_sample"],
    properties: {
      model_key: { type: "string" },
      sufficient_sample: { type: "boolean" },
      settled_count: { type: "integer", minimum: 0 },
      success_rate: {
        type: "number",
        format: "double",
        minimum: 0,
        maximum: 100,
        description: "Percentage (0-100) when sufficient_sample is true.",
      },
      avg_latency_ms: {
        type: "integer",
        minimum: 0,
        description: "Mean latency in milliseconds across settled succeeded tasks.",
      },
    },
  },
  PricingMetricsData: {
    type: "object",
    required: ["window_hours", "min_sample", "updated_at", "models"],
    properties: {
      window_hours: { type: "integer", example: 24 },
      min_sample: { type: "integer", example: 5 },
      updated_at: { type: "string", format: "date-time" },
      models: {
        type: "object",
        additionalProperties: ref("ModelMetricItem"),
      },
    },
  },
  PricingMetricsResponse: {
    type: "object",
    required: ["code", "message", "data", "request_id"],
    properties: {
      code: { type: "integer", enum: [0] },
      message: { type: "string", example: "success" },
      data: ref("PricingMetricsData"),
      request_id: { type: "string", format: "uuid" },
    },
  },
  CreditBalanceResponse: {
    type: "object",
    required: ["code", "message", "data", "request_id"],
    properties: {
      code: { type: "integer", enum: [0] },
      message: { type: "string", example: "success" },
      data: ref("CreditBalanceData"),
      request_id: { type: "string", format: "uuid" },
    },
  },
  SeedreamSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Seedream 4.0 and 4.5 share this request schema. input image count + effective batch_size must be at most 15.",
    properties: {
      prompt: { type: "string", minLength: 1 },
      image_urls: publicUrls(14),
      aspect_ratio: enumString([
        "1:1",
        "4:3",
        "3:4",
        "16:9",
        "9:16",
        "3:2",
        "2:3",
        "21:9",
      ]),
      resolution: enumString(["1K", "2K", "4K"], { default: "2K" }),
      batch_size: { type: "integer", minimum: 1, maximum: 15, default: 1 },
      seed: { type: "integer" },
      watermark: { type: "boolean", default: false },
    },
  },
  NanoBananaProSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    properties: {
      prompt: byteLimitedPrompt(10000),
      image_urls: publicUrls(8),
      aspect_ratio: enumString(imageRatios, { default: "1:1" }),
      resolution: enumString(["1K", "2K", "4K"], { default: "1K" }),
      output_format: enumString(["png", "jpg", "jpeg"], { default: "png" }),
    },
  },
  NanoBananaSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    properties: {
      prompt: byteLimitedPrompt(5000),
      image_urls: publicUrls(10),
      aspect_ratio: enumString(imageRatios, { default: "1:1" }),
      output_format: enumString(["png", "jpeg"], { default: "png" }),
    },
  },
  NanoBanana2SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    properties: {
      prompt: byteLimitedPrompt(20000),
      image_urls: publicUrls(14),
      aspect_ratio: enumString(nanoBanana2Ratios, { default: "auto" }),
      resolution: enumString(["1K", "2K", "4K"], { default: "1K" }),
      output_format: enumString(["png", "jpg", "jpeg"], { default: "jpg" }),
    },
  },
  NanoBanana2LiteSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    properties: {
      prompt: byteLimitedPrompt(20000),
      image_urls: publicUrls(10),
      aspect_ratio: enumString(nanoBanana2Ratios, { default: "auto" }),
    },
  },
  GPTImage2SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Omit image_urls for text-to-image; provide 1-10 public URLs for editing. Legacy 1K size presets cannot be combined with 2K/4K resolution or a conflicting aspect_ratio. Billed per request by resolution: 1K = 9, 2K = 24, 4K = 34 credits.",
    properties: {
      prompt: byteLimitedPrompt(32000),
      image_urls: publicUrls(10),
      resolution: enumString(["1K", "2K", "4K"], {
        default: "1K",
        description:
          "Case-insensitive. Billed per request: 1K = 9, 2K = 24, 4K = 34 credits.",
      }),
      aspect_ratio: enumString(
        [
          "auto",
          "1:1",
          "16:9",
          "9:16",
          "4:3",
          "3:4",
          "3:2",
          "2:3",
          "5:4",
          "4:5",
          "21:9",
        ],
        { default: "auto" },
      ),
      size: enumString(["auto", "1024x1024", "1536x1024", "1024x1536"], {
        description:
          "Legacy 1K pixel preset. Do not combine non-auto size with 2K/4K resolution or a conflicting aspect_ratio.",
      }),
      quality: enumString(["auto", "low", "medium", "high"]),
      output_format: enumString(["png", "jpeg", "webp"]),
    },
  },
  GPTImage25SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Omit image_urls for text-to-image; provide 1-16 images for image-to-image editing. One image per request. version, aspect_ratio, and reference images do not change the price.",
    properties: {
      prompt: byteLimitedPrompt(20000),
      version: enumString(["flare", "sunburst"], {
        default: "flare",
        description:
          "flare is faster; sunburst gives finer edits for product, ad, and multi-turn editing. Same price.",
      }),
      image_urls: {
        type: "array",
        maxItems: 16,
        items: {
          type: "string",
          pattern: "^(https?://|data:image/(jpeg|png|webp);base64,)",
          description:
            "HTTP(S) URL or base64 data URI. JPEG, PNG, or WebP only.",
        },
      },
      aspect_ratio: enumString(
        [
          "auto",
          "1:1",
          "16:9",
          "9:16",
          "4:3",
          "3:4",
          "3:2",
          "2:3",
          "5:4",
          "4:5",
          "21:9",
        ],
        { default: "auto" },
      ),
      resolution: enumString(["1K", "2K", "4K"], {
        default: "1K",
        description: "Billed per image: 1K = 14, 2K = 47, 4K = 62 credits.",
      }),
    },
  },
  Veo3SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt", "type"],
    description:
      "text-to-video must omit image_urls; image-to-video requires 1-2 images; reference-to-video requires 1-3 images and duration 8. veo3_quality supports 6 or 8 seconds and does not support reference-to-video. model and resolution select a fixed per-video price; duration does not change it.",
    properties: {
      prompt: { type: "string", minLength: 1 },
      type: enumString([
        "text-to-video",
        "image-to-video",
        "reference-to-video",
      ]),
      image_urls: publicUrls(3),
      duration: { type: "integer", enum: [4, 6, 8], default: 8 },
      resolution: enumString(["720p", "1080p", "4k"], { default: "720p" }),
      aspect_ratio: enumString(["16:9", "9:16", "Auto", "auto"], {
        default: "16:9",
      }),
      model: enumString(["veo3_fast", "veo3_lite", "veo3_quality"], {
        default: "veo3_fast",
        description:
          "veo3_fast (default), veo3_lite (lowest cost), or veo3_quality (highest fidelity; 6 or 8 seconds, no reference-to-video).",
      }),
      seeds: { type: "integer", minimum: 10000, maximum: 99999 },
      enable_translation: { type: "boolean" },
      watermark: { type: "string", maxLength: 128 },
    },
    allOf: [
      {
        oneOf: [
          {
            properties: { type: enumString(["text-to-video"]) },
            not: {
              required: ["image_urls"],
              properties: { image_urls: {} },
            },
          },
          {
            required: ["image_urls"],
            properties: {
              type: enumString(["image-to-video"]),
              image_urls: publicUrls(2, 1),
            },
          },
          {
            required: ["image_urls"],
            properties: {
              type: enumString(["reference-to-video"]),
              image_urls: publicUrls(3, 1),
              duration: { type: "integer", enum: [8], default: 8 },
            },
          },
        ],
      },
      {
        oneOf: [
          {
            properties: { model: enumString(["veo3_fast", "veo3_lite"]) },
          },
          {
            required: ["model"],
            properties: {
              model: enumString(["veo3_quality"]),
              type: enumString(["text-to-video", "image-to-video"]),
              duration: { type: "integer", enum: [6, 8] },
            },
          },
        ],
      },
    ],
  },
  SeedanceSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt", "type"],
    description:
      "Current HTTP contract: omit resolution for the 480p default. Explicit 480p is temporarily rejected by the shared gateway binding; explicit values may be 720p or 1080p. image-to-video requires exactly one image.",
    properties: {
      prompt: { type: "string", minLength: 1 },
      type: enumString(["text-to-video", "image-to-video"]),
      image_urls: publicUrls(1),
      duration: { type: "integer", enum: [5, 10], default: 5 },
      resolution: enumString(["720p", "1080p"], {
        description:
          "Omit this field to use the current 480p default. Explicit 480p is not accepted until the gateway binding is fixed.",
      }),
      aspect_ratio: enumString(seedanceRatios),
      seed: {
        type: "integer",
        minimum: -1,
        maximum: 4294967295,
      },
      watermark: { type: "boolean" },
      camera_fixed: { type: "boolean" },
    },
    allOf: [
      {
        oneOf: [
          {
            properties: { type: enumString(["text-to-video"]) },
            not: {
              required: ["image_urls"],
              properties: { image_urls: {} },
            },
          },
          {
            required: ["image_urls"],
            properties: {
              type: enumString(["image-to-video"]),
              image_urls: publicUrls(1, 1),
            },
          },
        ],
      },
    ],
  },
  TrajectoryPoint: {
    type: "object",
    required: ["x", "y"],
    properties: {
      x: {
        type: "integer",
        minimum: 1,
        description:
          "The backend currently rejects zero because of binding semantics, despite the intended non-negative range.",
      },
      y: {
        type: "integer",
        minimum: 1,
        description:
          "The backend currently rejects zero because of binding semantics, despite the intended non-negative range.",
      },
    },
  },
  DynamicMask: {
    type: "object",
    required: ["mask", "trajectories"],
    properties: {
      mask: { type: "string", format: "uri" },
      trajectories: {
        type: "array",
        minItems: 2,
        maxItems: 77,
        items: ref("TrajectoryPoint"),
      },
    },
  },
  CameraControlConfig: {
    type: "object",
    additionalProperties: false,
    description: "Exactly one property must be non-zero.",
    properties: Object.fromEntries(
      ["horizontal", "vertical", "pan", "tilt", "roll", "zoom"].map((key) => [
        key,
        { type: "number", minimum: -10, maximum: 10 },
      ]),
    ),
    allOf: [
      {
        oneOf: ["horizontal", "vertical", "pan", "tilt", "roll", "zoom"].map(
          (key) => ({
            required: [key],
            properties: { [key]: { not: { enum: [0] } } },
          }),
        ),
      },
    ],
  },
  CameraControl: {
    type: "object",
    additionalProperties: false,
    required: ["type"],
    properties: {
      type: enumString([
        "simple",
        "down_back",
        "forward_up",
        "right_turn_forward",
        "left_turn_forward",
      ]),
      config: ref("CameraControlConfig"),
    },
    allOf: [
      {
        oneOf: [
          {
            required: ["config"],
            properties: { type: enumString(["simple"]) },
          },
          {
            properties: {
              type: enumString([
                "down_back",
                "forward_up",
                "right_turn_forward",
                "left_turn_forward",
              ]),
            },
          },
        ],
      },
    ],
  },
  KlingSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt", "type", "quality_mode", "duration"],
    description:
      "image-to-video requires exactly one image_urls item; text-to-video must omit image_urls. image_tail, masks, and camera_control are mutually exclusive for image-to-video. aspect_ratio and sound are only valid for kling-v2-6.",
    properties: {
      prompt: byteLimitedPrompt(2500),
      type: enumString(["text-to-video", "image-to-video"]),
      image_urls: publicUrls(1),
      quality_mode: enumString(["std", "pro"]),
      model_name: enumString(
        [
          "kling-v1",
          "kling-v1-5",
          "kling-v1-6",
          "kling-v2-1",
          "kling-v2-1-master",
          "kling-v2-5-turbo",
          "kling-v2-6",
        ],
        { default: "kling-v1" },
      ),
      duration: { type: "integer", enum: [5, 10] },
      image_tail: { type: "string" },
      negative_prompt: {
        type: "string",
        description:
          "Optional negative prompt. The gateway enforces a 2500-byte UTF-8 limit.",
        "x-wizzx-maxBytes": 2500,
      },
      cfg_scale: {
        type: "number",
        minimum: 0,
        maximum: 1,
        description:
          "V1.x only. Explicit 0 is currently normalized to 0.5; omit for V2.x.",
      },
      aspect_ratio: enumString(["16:9", "9:16", "1:1"], {
        description: "kling-v2-6 only; defaults to 16:9 for that model.",
      }),
      sound: enumString(["on", "off"], {
        description: "kling-v2-6 only; defaults to off.",
      }),
      static_mask: { type: "string" },
      dynamic_masks: {
        type: "array",
        maxItems: 6,
        items: ref("DynamicMask"),
      },
      camera_control: ref("CameraControl"),
      callback_url: { type: "string", format: "uri" },
      external_task_id: { type: "string" },
    },
    allOf: [
      {
        oneOf: [
          {
            properties: {
              type: enumString(["text-to-video"]),
              model_name: enumString([
                "kling-v1",
                "kling-v1-6",
                "kling-v2-1-master",
                "kling-v2-5-turbo",
                "kling-v2-6",
              ]),
            },
            ...forbidProperties([
              "image_urls",
              "image_tail",
              "dynamic_masks",
              "static_mask",
            ]),
          },
          {
            required: ["image_urls"],
            properties: {
              type: enumString(["image-to-video"]),
              image_urls: publicUrls(1, 1),
            },
            allOf: [
              disallowPropertyGroupsTogether(
                ["image_tail"],
                ["dynamic_masks", "static_mask"],
              ),
              disallowPropertyGroupsTogether(
                ["image_tail"],
                ["camera_control"],
              ),
              disallowPropertyGroupsTogether(
                ["dynamic_masks", "static_mask"],
                ["camera_control"],
              ),
            ],
          },
        ],
      },
      {
        oneOf: [
          {
            required: ["model_name"],
            properties: { model_name: enumString(["kling-v2-6"]) },
          },
          {
            properties: {
              model_name: enumString([
                "kling-v1",
                "kling-v1-5",
                "kling-v1-6",
                "kling-v2-1",
                "kling-v2-1-master",
                "kling-v2-5-turbo",
              ]),
            },
            ...forbidProperties(["sound", "aspect_ratio"]),
          },
        ],
      },
      {
        oneOf: [
          {
            properties: {
              model_name: enumString(["kling-v1", "kling-v1-5", "kling-v1-6"]),
            },
          },
          {
            required: ["model_name"],
            properties: {
              model_name: enumString([
                "kling-v2-1",
                "kling-v2-1-master",
                "kling-v2-5-turbo",
                "kling-v2-6",
              ]),
            },
            ...forbidProperties(["cfg_scale"]),
          },
        ],
      },
    ],
  },
});

const charLimitedPrompt = (maxLength, description) => ({
  type: "string",
  minLength: 1,
  maxLength,
  description:
    description ?? `Required prompt, at most ${maxLength} Unicode characters.`,
});
const optionalText = (maxLength, description) => ({
  type: "string",
  maxLength,
  ...(description ? { description } : {}),
});
const musicTaskId = (description) => ({
  type: "string",
  format: "uuid",
  description,
});
const unitWeight = (description) => ({
  type: "number",
  minimum: 0,
  maximum: 1,
  description,
});
const musicAudioUrl = {
  ...publicUrl,
  maxLength: 2048,
  description: "Publicly reachable HTTP(S) audio URL, at most 2048 characters.",
};
const musicKeys = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
].flatMap((note) => [note, `${note}m`]);

// Every public field of POST /api/v1/music/{action}; each action accepts the
// subset listed in musicActions.
const musicFieldSchemas = {
  prompt: {
    type: "string",
    maxLength: 5000,
    description:
      "Lyrics in custom mode (at most 5000 characters). A description (at most 3000 characters) for generate inspiration mode, the lyrics topic, and the sounds description.",
  },
  gpt_description: optionalText(
    3000,
    "Song description for inspiration mode (custom=false) on actions other than generate.",
  ),
  custom: {
    type: "boolean",
    description:
      "Custom (lyrics) mode. generate defaults to false; extend defaults to true; upload-cover requires it; cover, add-vocals, add-instrumental, add-stem, mashup, and sample infer it when omitted (prompt, style, or title means true; gpt_description means false).",
  },
  instrumental: {
    type: "boolean",
    default: false,
    description: "No vocals. Cannot be combined with vocal_gender.",
  },
  version: enumString(["v6", "v6-wild", "v6-mini", "v5.5", "v5"], {
    default: "v6",
    description:
      "Case-insensitive. All versions cost the same (upload-cover and upload-extend require V6; add-stem requires V5.5 or V6). Cannot be combined with custom_model_task_id.",
  }),
  custom_model_task_id: musicTaskId(
    "task_id of your SUCCEEDED create-model task. Replaces version; cannot be combined with version or persona_task_id.",
  ),
  persona_task_id: musicTaskId(
    "task_id of your SUCCEEDED persona or create-voice task. Custom mode only.",
  ),
  title: optionalText(80, "Custom mode only on actions with a mode switch."),
  style: optionalText(
    1000,
    "Style tags. Custom mode only on actions with a mode switch. Required by upsample-tags.",
  ),
  negative_tags: optionalText(
    1000,
    "Styles to avoid. Custom mode only on actions with a mode switch.",
  ),
  style_weight: unitWeight(
    "How strongly to follow style, 0-1. Custom mode only on actions other than generate.",
  ),
  weirdness: unitWeight("How experimental the result is, 0-1."),
  audio_weight: unitWeight(
    "How closely to follow the source audio, 0-1. Custom mode only on actions other than generate.",
  ),
  vocal_gender: enumString(["Male", "Female"], {
    description:
      "Case-insensitive; m and f are accepted. Cannot be combined with instrumental=true.",
  }),
  auto_lyrics: {
    type: "boolean",
    default: false,
    description: "Custom mode only.",
  },
  variety: enumString(["off", "normal", "high", "extra", "max"]),
  max_mode: {
    type: "boolean",
    default: false,
    description:
      "Higher quality at double the price. Requires custom mode on actions with a mode switch.",
  },
  audio_format: enumString(["mp3", "m4a", "wav"]),
  duration: {
    type: "integer",
    minimum: 10,
    maximum: 360,
    description:
      "Target length in seconds; actual length may differ. Custom mode only on actions with a mode switch. Does not change the price.",
  },
  task_id: musicTaskId(
    "Source task: one of your SUCCEEDED suno tasks that produced tracks.",
  ),
  audio_index: {
    type: "integer",
    minimum: 1,
    maximum: 20,
    default: 1,
    description: "1-based result.tracks[].index of the source task.",
  },
  task_ids: {
    type: "array",
    minItems: 2,
    maxItems: 2,
    items: { type: "string", format: "uuid" },
    description: "mashup: exactly two source tasks.",
  },
  audio_indexes: {
    type: "array",
    minItems: 2,
    maxItems: 2,
    items: { type: "integer", minimum: 1, maximum: 20 },
    default: [1, 1],
    description: "mashup: track index for each task_ids entry.",
  },
  audio_url: musicAudioUrl,
  audio_urls: {
    type: "array",
    minItems: 1,
    maxItems: 24,
    items: musicAudioUrl,
    description:
      "inspo: 1-4 reference audio URLs. create-model: 6-24 training audio URLs.",
  },
  continue_at: {
    type: "number",
    minimum: 1,
    description:
      "Seconds into the source audio where the continuation starts. For extend it must be less than the source track duration.",
  },
  start_s: {
    type: "number",
    minimum: 0,
    description: "Section start in seconds.",
  },
  end_s: {
    type: "number",
    minimum: 0,
    exclusiveMinimum: true,
    description:
      "Section end in seconds. Greater than start_s and not beyond the source track duration.",
  },
  fade_duration: {
    type: "number",
    minimum: 0,
    exclusiveMinimum: true,
    description: "Fade length in seconds; not longer than the source track.",
  },
  speed: { type: "number", minimum: 0.25, maximum: 4 },
  keep_pitch: { type: "boolean", default: true },
  stem_type: enumString(musicStemTypes, {
    default: "lead_vocal",
    description: "Case-insensitive.",
  }),
  infill_lyrics: optionalText(
    5000,
    "replace-section: lyrics for the replaced section.",
  ),
  variation_category: enumString(["subtle", "normal", "high"]),
  sound_type: enumString(["one-shot", "loop"]),
  bpm: { type: "integer", minimum: 1, maximum: 300 },
  key: enumString(musicKeys, {
    description: "Sharp notation; append m for minor.",
  }),
  lyrics_model: enumString(["classic", "remi"]),
  name: optionalText(80, "create-model or persona name."),
  description: optionalText(1000, "persona description."),
  formats: {
    type: "array",
    minItems: 1,
    items: enumString(["mp3", "m4a", "wav"]),
    description: "Duplicates are ignored.",
  },
};
{
  const accepted = new Set(musicActions.flatMap(({ accepted }) => accepted));
  const documented = new Set(Object.keys(musicFieldSchemas));
  for (const field of accepted) {
    if (!documented.has(field))
      throw new Error(`Undocumented music field: ${field}`);
  }
  for (const field of documented) {
    if (!accepted.has(field))
      throw new Error(`Music field accepted by no action: ${field}`);
  }
}

const noImages = {
  not: {
    required: ["image_urls"],
    properties: { image_urls: {} },
  },
};
const klingV3Properties = (maxImages) => ({
  prompt: charLimitedPrompt(2500),
  image_urls: publicUrls(maxImages),
  resolution: enumString(["720p", "1080p"], {
    default: "720p",
    description: "720p (standard) or 1080p (professional). 4K is not offered.",
  }),
  duration: { type: "integer", minimum: 3, maximum: 15, default: 5 },
  aspect_ratio: enumString(["16:9", "9:16", "1:1"], {
    description:
      "Defaults to 16:9. In image-to-video the first frame's ratio may take precedence.",
  }),
  generate_audio: {
    type: "boolean",
    default: false,
    description:
      "Generate native audio. Audio selects a higher per-second rate.",
  },
  negative_prompt: optionalText(2500),
});

Object.assign(api.components.schemas, {
  Seedream5ProSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Omit image_urls for text-to-image or provide exactly one reference image for editing. One image per request. Billed per image by resolution; 1.5K costs the same as 1K. aspect_ratio, output_format, and the reference image do not change the price.",
    properties: {
      prompt: charLimitedPrompt(4000),
      image_urls: {
        type: "array",
        maxItems: 1,
        items: {
          type: "string",
          pattern: "^(https?://|data:image/(jpeg|png|webp);base64,)",
          description:
            "HTTP(S) URL or base64 data URI. JPEG, PNG, or WebP only.",
        },
      },
      aspect_ratio: enumString(
        [
          "auto",
          "1:1",
          "4:3",
          "3:4",
          "16:9",
          "9:16",
          "3:2",
          "2:3",
          "2:1",
          "1:2",
          "21:9",
        ],
        { default: "auto" },
      ),
      resolution: enumString(["1K", "1.5K", "2K"], {
        default: "1K",
        description:
          "Case-insensitive. Billed per image: 1K = 54, 1.5K = 54, 2K = 108 credits.",
      }),
      output_format: enumString(["jpeg", "png"], { default: "jpeg" }),
    },
  },
  QwenImage2SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Shared by qwen-image-2.0 and qwen-image-2.0-pro. Omit image_urls for text-to-image or provide 1-3 public URLs for image-to-image. One image per request; 1K and 2K cost the same.",
    properties: {
      prompt: charLimitedPrompt(800),
      negative_prompt: optionalText(500),
      image_urls: publicUrls(3),
      aspect_ratio: enumString(
        ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3"],
        { default: "1:1" },
      ),
      resolution: enumString(["1K", "2K"], {
        default: "1K",
        description: "Case-insensitive. Does not change the price.",
      }),
    },
  },
  KlingV3SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt", "type"],
    description:
      "text-to-video must omit image_urls; image-to-video takes 1 image (first frame) or 2 images (first and last frame). Billed per second by resolution and generate_audio.",
    properties: {
      ...klingV3Properties(2),
      type: enumString(["text-to-video", "image-to-video"]),
    },
    allOf: [
      {
        oneOf: [
          {
            properties: { type: enumString(["text-to-video"]) },
            ...noImages,
          },
          {
            required: ["image_urls"],
            properties: {
              type: enumString(["image-to-video"]),
              image_urls: publicUrls(2, 1),
            },
          },
        ],
      },
    ],
  },
  KlingV3OmniSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt", "type"],
    description:
      "text-to-video must omit image_urls; image-to-video takes 1-2 frames (first, last); reference-to-video takes 1-7 reference images that the prompt can cite as <<<image_1>>> ... <<<image_N>>>. Reference images are not billed.",
    properties: {
      ...klingV3Properties(7),
      type: enumString([
        "text-to-video",
        "image-to-video",
        "reference-to-video",
      ]),
    },
    allOf: [
      {
        oneOf: [
          {
            properties: { type: enumString(["text-to-video"]) },
            ...noImages,
          },
          {
            required: ["image_urls"],
            properties: {
              type: enumString(["image-to-video"]),
              image_urls: publicUrls(2, 1),
            },
          },
          {
            required: ["image_urls"],
            properties: {
              type: enumString(["reference-to-video"]),
              image_urls: publicUrls(7, 1),
            },
          },
        ],
      },
    ],
  },
  Seedance20MiniSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt", "type"],
    description:
      "text-to-video must omit image_urls; image-to-video takes 1 image (first frame) or 2 images (first and last frame). Billed per second by resolution; audio is included at no extra charge.",
    properties: {
      prompt: charLimitedPrompt(4000),
      type: enumString(["text-to-video", "image-to-video"]),
      image_urls: publicUrls(2),
      aspect_ratio: enumString(
        ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "adaptive", "auto"],
        {
          description:
            "Defaults to 16:9 for text-to-video and adaptive for image-to-video. auto is an alias of adaptive.",
        },
      ),
      resolution: enumString(["480p", "720p"], { default: "720p" }),
      duration: { type: "integer", minimum: 4, maximum: 15, default: 5 },
      generate_audio: { type: "boolean", default: true },
      seed: {
        type: "integer",
        minimum: -1,
        maximum: 4294967295,
        description: "-1 means random.",
      },
    },
    allOf: [
      {
        oneOf: [
          {
            properties: { type: enumString(["text-to-video"]) },
            ...noImages,
          },
          {
            required: ["image_urls"],
            properties: {
              type: enumString(["image-to-video"]),
              image_urls: publicUrls(2, 1),
            },
          },
        ],
      },
    ],
  },
  PixverseV6SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt", "type"],
    description:
      "text-to-video must omit image_urls. image-to-video takes 1 image, or 2 images for a first/last-frame transition (duration 5 or 8 only), and must omit aspect_ratio because the output follows the input image. reference-to-video fuses 1-7 reference images. Billed per second by resolution and generate_audio.",
    properties: {
      prompt: charLimitedPrompt(5000),
      type: enumString([
        "text-to-video",
        "image-to-video",
        "reference-to-video",
      ]),
      image_urls: publicUrls(7),
      aspect_ratio: enumString(
        ["16:9", "4:3", "1:1", "3:4", "9:16", "2:3", "3:2", "21:9"],
        {
          description:
            "Text-to-video and reference-to-video only; defaults to 16:9. Rejected for image-to-video.",
        },
      ),
      resolution: enumString(["360p", "540p", "720p", "1080p"], {
        default: "540p",
      }),
      duration: { type: "integer", minimum: 1, maximum: 15, default: 5 },
      generate_audio: {
        type: "boolean",
        default: false,
        description:
          "Add an audio track. Audio selects a higher per-second rate.",
      },
      negative_prompt: optionalText(2048),
      seed: { type: "integer", minimum: 0, maximum: 2147483647 },
    },
    allOf: [
      {
        oneOf: [
          {
            properties: { type: enumString(["text-to-video"]) },
            ...noImages,
          },
          {
            required: ["image_urls"],
            properties: {
              type: enumString(["image-to-video"]),
              image_urls: publicUrls(2, 1),
            },
            not: {
              required: ["aspect_ratio"],
              properties: { aspect_ratio: {} },
            },
          },
          {
            required: ["image_urls"],
            properties: {
              type: enumString(["reference-to-video"]),
              image_urls: publicUrls(7, 1),
            },
          },
        ],
      },
    ],
  },
  GrokImagineVideo15SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "type is optional and inferred from image inputs: none means text-to-video; image_urls (1-7 references) or first_frame_image (+ optional last_frame_image) means image-to-video. first_frame_image/last_frame_image are mutually exclusive with image_urls, and last_frame_image requires first_frame_image. At 1080p, only text-to-video or first_frame_image alone is accepted (image_urls and last_frame_image are rejected). Billed per second by resolution: 480p = 20, 720p = 37, 1080p = 68 credits/s.",
    properties: {
      prompt: { type: "string", minLength: 1 },
      type: enumString(["text-to-video", "image-to-video"]),
      image_urls: publicUrls(7),
      first_frame_image: publicUrl,
      last_frame_image: publicUrl,
      aspect_ratio: enumString(["16:9", "9:16", "1:1", "3:2", "2:3"], {
        default: "16:9",
      }),
      resolution: enumString(["480p", "720p", "1080p"], { default: "720p" }),
      duration: { type: "integer", minimum: 6, maximum: 15, default: 6 },
    },
    allOf: [
      disallowPropertyGroupsTogether(
        ["image_urls"],
        ["first_frame_image", "last_frame_image"],
      ),
      {
        not: {
          required: ["last_frame_image"],
          not: { required: ["first_frame_image"] },
        },
      },
      {
        not: {
          required: ["resolution"],
          properties: { resolution: enumString(["1080p"]) },
          anyOf: [hasProperty("image_urls"), hasProperty("last_frame_image")],
        },
      },
      {
        not: {
          required: ["type"],
          properties: { type: enumString(["text-to-video"]) },
          anyOf: [
            hasProperty("image_urls"),
            hasProperty("first_frame_image"),
            hasProperty("last_frame_image"),
          ],
        },
      },
      {
        not: {
          required: ["type"],
          properties: { type: enumString(["image-to-video"]) },
          not: {
            anyOf: [hasProperty("image_urls"), hasProperty("first_frame_image")],
          },
        },
      },
    ],
  },
  GeminiOmniFlashSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "type is optional and inferred from image_urls: none means text-to-video, 1 image means image-to-video (first frame), 3 images means reference-to-video. reference-to-video accepts 1 or 3 images (2 is rejected). Billed per request by resolution and duration; reference images are not billed.",
    properties: {
      prompt: { type: "string", minLength: 1 },
      type: enumString([
        "text-to-video",
        "image-to-video",
        "reference-to-video",
      ]),
      image_urls: publicUrls(3),
      aspect_ratio: enumString(["16:9", "9:16"], { default: "16:9" }),
      resolution: enumString(["720p", "1080p", "4k"], { default: "720p" }),
      duration: { type: "integer", enum: [4, 6, 8, 10], default: 6 },
    },
    allOf: [
      {
        not: {
          required: ["image_urls"],
          properties: { image_urls: { minItems: 2, maxItems: 2 } },
        },
      },
      {
        not: {
          required: ["type", "image_urls"],
          properties: { type: enumString(["text-to-video"]) },
        },
      },
      {
        not: {
          required: ["type", "image_urls"],
          properties: {
            type: enumString(["image-to-video"]),
            image_urls: { minItems: 2 },
          },
        },
      },
    ],
  },
  Wan26FlashSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["image_urls"],
    description:
      "Image-to-video only, silent output. Provide exactly one first-frame image; the output aspect ratio follows the image. Billed per second by resolution.",
    properties: {
      image_urls: publicUrls(1, 1),
      prompt: optionalText(1500, "Optional prompt, at most 1500 characters."),
      type: enumString(["image-to-video"], { default: "image-to-video" }),
      resolution: enumString(["720p", "1080p"], { default: "720p" }),
      duration: { type: "integer", minimum: 2, maximum: 15, default: 5 },
      negative_prompt: optionalText(500),
      prompt_extend: {
        type: "boolean",
        description: "Smart prompt rewriting. Enabled unless set to false.",
      },
      shot_type: enumString(["single", "multi"], {
        description:
          "Single-shot or multi-shot narrative. Requires prompt_extend not to be false.",
      }),
      seed: { type: "integer", minimum: 0 },
    },
    not: {
      required: ["shot_type", "prompt_extend"],
      properties: { prompt_extend: { enum: [false] } },
    },
  },
  SunoSubmitRequest: {
    type: "object",
    additionalProperties: false,
    description:
      "Legacy entry for Suno music generation; identical to POST /api/v1/music/generate. Inspiration mode (custom=false) takes a song description in prompt. Custom mode (custom=true) takes lyrics in prompt plus optional title, style, negative_tags, auto_lyrics, persona_task_id, max_mode, and duration. One request usually returns 2 tracks. Billed per request; max_mode doubles the price.",
    properties: {
      prompt: {
        type: "string",
        description:
          "Inspiration mode: required song description, at most 3000 characters. Custom mode: lyrics, at most 5000 characters; required unless instrumental is true.",
        maxLength: 5000,
      },
      custom: { type: "boolean", default: false },
      instrumental: {
        type: "boolean",
        default: false,
        description:
          "No vocals. A custom-mode instrumental needs prompt or style.",
      },
      version: musicFieldSchemas.version,
      custom_model_task_id: musicFieldSchemas.custom_model_task_id,
      persona_task_id: musicFieldSchemas.persona_task_id,
      title: optionalText(80, "Custom mode only."),
      style: optionalText(1000, "Custom mode only. Style tags."),
      negative_tags: optionalText(1000, "Custom mode only. Styles to avoid."),
      style_weight: musicFieldSchemas.style_weight,
      weirdness: musicFieldSchemas.weirdness,
      audio_weight: musicFieldSchemas.audio_weight,
      vocal_gender: musicFieldSchemas.vocal_gender,
      auto_lyrics: musicFieldSchemas.auto_lyrics,
      variety: musicFieldSchemas.variety,
      max_mode: {
        type: "boolean",
        default: false,
        description: "Custom mode only. Higher quality at double the price.",
      },
      audio_format: musicFieldSchemas.audio_format,
      duration: {
        type: "integer",
        minimum: 10,
        maximum: 360,
        description:
          "Custom mode only. Target length in seconds; actual length may differ. Does not change the price.",
      },
    },
    allOf: [
      {
        oneOf: [
          {
            required: ["prompt"],
            properties: {
              custom: { type: "boolean", enum: [false] },
              prompt: { type: "string", minLength: 1, maxLength: 3000 },
              max_mode: { type: "boolean", enum: [false] },
              auto_lyrics: { type: "boolean", enum: [false] },
            },
            ...forbidProperties([
              "title",
              "style",
              "negative_tags",
              "duration",
              "persona_task_id",
            ]),
          },
          {
            required: ["custom"],
            properties: { custom: { type: "boolean", enum: [true] } },
          },
        ],
      },
      {
        not: {
          required: ["instrumental", "vocal_gender"],
          properties: { instrumental: { enum: [true] } },
        },
      },
      { not: { required: ["custom_model_task_id", "version"] } },
      { not: { required: ["custom_model_task_id", "persona_task_id"] } },
    ],
  },
  MusicActionRequest: {
    type: "object",
    additionalProperties: false,
    description:
      "Request body for POST /api/v1/music/{action}. Each action accepts only its own fields, listed per action in x-wizzx-music-actions; sending a field the action does not accept returns 422. Earlier tasks are referenced by Wizzx task_id only and must be your own SUCCEEDED suno tasks.",
    properties: musicFieldSchemas,
    "x-wizzx-music-actions": Object.fromEntries(
      musicActions.map(
        ({ action, group, required, accepted, source, result }) => [
          action,
          { group, required, accepted, source, result },
        ],
      ),
    ),
  },
  MusicTrack: {
    type: "object",
    required: ["index"],
    properties: {
      index: {
        type: "integer",
        minimum: 1,
        description:
          "1-based position. Pass it as audio_index (or an audio_indexes entry) to reference this track.",
      },
      audio_url: {
        type: "string",
        format: "uri",
        description: "May be absent, for example on upload tasks.",
      },
      image_url: { type: "string", format: "uri" },
      video_url: { type: "string", format: "uri" },
      title: { type: "string" },
      style: { type: "string" },
      lyrics: { type: "string" },
      duration: { type: "number", description: "Seconds." },
    },
  },
  MusicLyrics: {
    type: "object",
    required: ["text"],
    properties: {
      title: { type: "string" },
      text: { type: "string" },
      style: { type: "string" },
    },
  },
  MusicFile: {
    type: "object",
    required: ["format", "url"],
    properties: {
      format: enumString(["mp3", "m4a", "wav"]),
      url: { type: "string", format: "uri" },
    },
  },
  MusicBPM: {
    type: "object",
    required: ["avg"],
    properties: {
      avg: { type: "number" },
      min: { type: "number" },
      max: { type: "number" },
    },
  },
  MusicTaskResult: {
    type: "object",
    description:
      "Structured output of a finished music task. Present only when the task produced structured output; which fields are set depends on the action. Tasks finished before 2026-10-15 have no result.",
    properties: {
      tracks: {
        type: "array",
        items: ref("MusicTrack"),
        description:
          "Audio tracks in order. Set by generate, extend, cover, stems, and every other track-producing action.",
      },
      lyrics: {
        type: "array",
        items: ref("MusicLyrics"),
        description: "lyrics action.",
      },
      style: { type: "string", description: "upsample-tags: enhanced style." },
      files: {
        type: "array",
        items: ref("MusicFile"),
        description: "download action, in request order.",
      },
      video_url: {
        type: "string",
        format: "uri",
        description: "music-video action: MP4 URL.",
      },
      bpm: ref("MusicBPM"),
      persona_id: {
        type: "string",
        description:
          "persona and create-voice actions. Informational; reference the persona with this task's task_id as persona_task_id.",
      },
      model_id: {
        type: "string",
        description:
          "create-model action. Informational; reference the model with this task's task_id as custom_model_task_id.",
      },
      midi: {
        type: "object",
        additionalProperties: true,
        description: "midi action: {state, instruments[{name, notes[]}]}.",
      },
      aligned_lyrics: {
        type: "object",
        additionalProperties: true,
        description: "aligned-lyrics action: {alignment[], waveform_data}.",
      },
      data: {
        description: "Raw result for an action whose output has no documented structure.",
      },
    },
  },
});

const httpOrDataImageUrls = (maxItems) => ({
  type: "array",
  maxItems,
  items: {
    type: "string",
    pattern: "^(https?://|data:image/(jpeg|png|webp);base64,)",
    description: "HTTP(S) URL or base64 data URI. JPEG, PNG, or WebP only.",
  },
});

const flux3ImageRatios = [
  "auto",
  "1:1",
  "16:9",
  "9:16",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
  "4:5",
  "5:4",
  "7:5",
  "5:7",
  "2:1",
  "1:2",
  "21:9",
  "9:21",
];

const ideogramImageSizes = [
  "square",
  "square_hd",
  "portrait_4_3",
  "portrait_16_9",
  "landscape_4_3",
  "landscape_16_9",
];

Object.assign(api.components.schemas, {
  // === 24 New Image Models (Slices A, B, C) ===
  NanoBanana21SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Google Nano Banana 2.1 text-to-image and multi-reference editing (up to 14 images). Billed per image by resolution: 1K = 19, 2K = 22, 4K = 28 credits.",
    properties: {
      prompt: charLimitedPrompt(20000),
      image_urls: httpOrDataImageUrls(14),
      aspect_ratio: enumString(
        [
          "auto",
          "1:1",
          "2:3",
          "3:2",
          "3:4",
          "4:3",
          "4:5",
          "5:4",
          "9:16",
          "16:9",
          "21:9",
          "1:4",
          "4:1",
          "1:8",
          "8:1",
        ],
        { default: "auto" },
      ),
      resolution: enumString(["1K", "2K", "4K"], { default: "1K" }),
    },
  },
  Imagen4SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Google Imagen 4 text-to-image generation. Billed per image by variant: fast = 31, standard = 62, ultra = 93 credits.",
    properties: {
      prompt: charLimitedPrompt(5000),
      variant: enumString(["fast", "standard", "ultra"], {
        default: "standard",
      }),
      aspect_ratio: enumString(["1:1", "16:9", "9:16", "3:4", "4:3", "auto"], {
        default: "1:1",
      }),
      negative_prompt: optionalText(5000),
      seed: { type: "integer", minimum: 0 },
    },
  },
  GPTImage26SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "OpenAI GPT Image 2.6 generation and editing (up to 16 references). Billed per image by resolution: 1K = 14, 2K = 47, 4K = 62 credits.",
    properties: {
      prompt: charLimitedPrompt(20000),
      version: enumString(["flare", "sunburst"], { default: "flare" }),
      image_urls: httpOrDataImageUrls(16),
      aspect_ratio: enumString(
        [
          "auto",
          "1:1",
          "16:9",
          "9:16",
          "4:3",
          "3:4",
          "3:2",
          "2:3",
          "5:4",
          "4:5",
          "21:9",
        ],
        { default: "auto" },
      ),
      resolution: enumString(["1K", "2K", "4K"], { default: "1K" }),
      quality: enumString(["auto", "low", "medium", "high", "xhigh", "max"]),
      output_format: enumString(["png", "jpeg", "webp"]),
    },
  },
  GrokImagineImage2SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "xAI Grok Imagine Image 2.0 generation and editing (up to 5 public HTTP(S) reference images). Flat 29 credits per image.",
    properties: {
      prompt: charLimitedPrompt(5000),
      image_urls: publicUrls(5),
      aspect_ratio: enumString(
        ["1:1", "16:9", "9:16", "3:2", "2:3", "4:3", "3:4"],
        { default: "1:1" },
      ),
    },
  },
  MidjourneySubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Midjourney image grid generation (up to 4 images per request). speed=turbo is rejected on versions 8.2, 8.1, and niji-8. Billed per request by speed: relax = 70, fast = 85, turbo = 154 credits.",
    properties: {
      prompt: charLimitedPrompt(4000),
      speed: enumString(["relax", "fast", "turbo"], { default: "fast" }),
      version: enumString(
        ["8.2", "8.1", "7", "6.1", "5.2", "5.1", "niji-8", "niji-7", "niji-6"],
        { default: "8.2" },
      ),
      aspect_ratio: enumString(
        [
          "1:1",
          "16:9",
          "9:16",
          "4:3",
          "3:4",
          "3:2",
          "2:3",
          "4:5",
          "5:4",
          "21:9",
        ],
        { default: "1:1" },
      ),
      image_urls: publicUrls(5),
      negative_prompt: optionalText(1000),
      stylize: { type: "integer", minimum: 0, maximum: 1000 },
      chaos: { type: "integer", minimum: 0, maximum: 100 },
      weird: { type: "integer", minimum: 0, maximum: 3000 },
      raw: { type: "boolean" },
      seed: { type: "integer", minimum: 0, maximum: 4294967295 },
    },
    not: {
      required: ["speed"],
      properties: {
        speed: enumString(["turbo"]),
        version: enumString(["8.2", "8.1", "niji-8"]),
      },
    },
  },
  MuseImageSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Muse Image generation and editing (up to 9 public HTTP(S) references). Flat 8 credits per image.",
    properties: {
      prompt: charLimitedPrompt(5000),
      image_urls: publicUrls(9),
      aspect_ratio: enumString(
        ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"],
        { default: "auto" },
      ),
    },
  },
  HunyuanImage35SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Tencent Hunyuan Image 3.5 generation and editing (up to 5 references). Billed per image by resolution: 1K = 30, 2K = 30, 4K = 40 credits.",
    properties: {
      prompt: charLimitedPrompt(4000),
      image_urls: httpOrDataImageUrls(5),
      aspect_ratio: enumString(
        [
          "auto",
          "1:1",
          "2:3",
          "3:2",
          "3:4",
          "4:3",
          "4:5",
          "5:4",
          "9:16",
          "16:9",
          "21:9",
        ],
        { default: "auto" },
      ),
      resolution: enumString(["1K", "2K", "4K"], { default: "1K" }),
      negative_prompt: optionalText(2000),
      seed: { type: "integer", minimum: 0 },
    },
  },
  Flux2MaxSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Black Forest Labs FLUX.2 Max generation and multi-reference editing (up to 8 references). Billed per image by resolution: 1MP = 87, 2MP = 124, 3MP = 160, 4MP = 197 credits.",
    properties: {
      prompt: charLimitedPrompt(5000),
      image_urls: publicUrls(8),
      aspect_ratio: enumString(
        [
          "auto",
          "1:1",
          "4:3",
          "3:4",
          "16:9",
          "9:16",
          "3:2",
          "2:3",
          "21:9",
          "9:21",
        ],
        { default: "1:1" },
      ),
      resolution: enumString(["1MP", "2MP", "3MP", "4MP"], { default: "2MP" }),
      output_format: enumString(["jpeg", "png", "webp"], { default: "jpeg" }),
      prompt_upsampling: { type: "boolean" },
      safety_tolerance: { type: "integer", minimum: 0, maximum: 5 },
      seed: { type: "integer", minimum: 0 },
    },
  },
  Flux3ImageSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Black Forest Labs FLUX.3 image generation and editing (up to 8 references). Billed per image by resolution: 768sq = 51, 1k = 60, 1.5k = 87, 2k = 124, 4k = 748 credits.",
    properties: {
      prompt: charLimitedPrompt(5000),
      image_urls: publicUrls(8),
      aspect_ratio: enumString(flux3ImageRatios, { default: "auto" }),
      resolution: enumString(["768sq", "1k", "1.5k", "2k", "4k"], {
        default: "1k",
      }),
      grounding: { type: "boolean" },
      safety_tolerance: { type: "integer", minimum: 0, maximum: 5 },
    },
  },
  Flux3KleinSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Black Forest Labs FLUX.3 Klein fast generation and editing (up to 8 references). Billed per image by resolution: 768sq = 10, 1k = 12, 1.5k = 14, 2k = 18, 4k = 45 credits.",
    properties: {
      prompt: charLimitedPrompt(5000),
      image_urls: publicUrls(8),
      aspect_ratio: enumString(flux3ImageRatios, { default: "auto" }),
      resolution: enumString(["768sq", "1k", "1.5k", "2k", "4k"], {
        default: "1k",
      }),
      steps: { type: "integer", minimum: 1, maximum: 16 },
      output_format: enumString(["jpeg", "png"], { default: "jpeg" }),
      safety_tolerance: { type: "integer", minimum: 0, maximum: 5 },
      seed: { type: "integer", minimum: 0 },
    },
  },
  IdeogramV3SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Ideogram V3 text-to-image, remix (image_url + optional strength), and masked edit (image_url + mask_url, without strength). Billed per image by rendering_speed: TURBO = 27, BALANCED = 54, QUALITY = 77 credits.",
    properties: {
      prompt: charLimitedPrompt(5000),
      rendering_speed: enumString(["TURBO", "BALANCED", "QUALITY"], {
        default: "BALANCED",
      }),
      style: enumString(["AUTO", "GENERAL", "REALISTIC", "DESIGN"], {
        default: "AUTO",
      }),
      image_size: enumString(ideogramImageSizes, { default: "square_hd" }),
      image_url: publicUrl,
      mask_url: publicUrl,
      strength: { type: "number", minimum: 0.01, maximum: 1 },
      expand_prompt: { type: "boolean" },
      negative_prompt: optionalText(5000),
      seed: { type: "integer", minimum: 0 },
    },
    allOf: [
      disallowPropertyGroupsTogether(["mask_url"], ["strength"]),
      {
        not: {
          anyOf: [hasProperty("mask_url"), hasProperty("strength")],
          not: { required: ["image_url"] },
        },
      },
    ],
  },
  IdeogramCharacterSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt", "reference_image_urls"],
    description:
      "Ideogram Character consistent-character generation, remix, and masked edit from one portrait reference. Billed per image by rendering_speed: TURBO = 93, BALANCED = 139, QUALITY = 185 credits.",
    properties: {
      prompt: charLimitedPrompt(5000),
      reference_image_urls: publicUrls(1, 1),
      rendering_speed: enumString(["TURBO", "BALANCED", "QUALITY"], {
        default: "BALANCED",
      }),
      style: enumString(["AUTO", "REALISTIC", "FICTION"], {
        default: "AUTO",
      }),
      image_size: enumString(ideogramImageSizes, { default: "square_hd" }),
      image_url: publicUrl,
      mask_url: publicUrl,
      strength: { type: "number", minimum: 0.01, maximum: 1 },
      expand_prompt: { type: "boolean" },
      negative_prompt: optionalText(5000),
      seed: { type: "integer", minimum: 0 },
    },
    allOf: [
      disallowPropertyGroupsTogether(["mask_url"], ["strength"]),
      {
        not: {
          anyOf: [hasProperty("mask_url"), hasProperty("strength")],
          not: { required: ["image_url"] },
        },
      },
    ],
  },
  RecraftRemoveBackgroundSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["image_url"],
    description:
      "Promptless background removal by Recraft. Do not send prompt. Flat 8 credits per request.",
    properties: {
      image_url: publicUrl,
    },
  },
  RecraftCrispUpscaleSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["image_url"],
    description:
      "Promptless crisp image upscaling by Recraft. Do not send prompt. Flat 4 credits per request.",
    properties: {
      image_url: publicUrl,
    },
  },
  KlingV4ImageSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Kuaishou Kling v4 Image 2k/4k/8k generation and multi-reference editing (up to 10 references). Base credits: 2k = 87, 4k = 131, 8k = 218, plus +4 credits per item in image_urls.",
    properties: {
      prompt: charLimitedPrompt(20000),
      image_urls: publicUrls(10),
      aspect_ratio: enumString(
        ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "21:9"],
        { default: "auto" },
      ),
      resolution: enumString(["2k", "4k", "8k"], { default: "2k" }),
    },
  },
  MinimaxH3ImageSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "MiniMax H3 Image generation and editing (up to 16 references). Base credits: 1K/2K = 14, 4K = 43, plus +4 credits per item in image_urls.",
    properties: {
      prompt: charLimitedPrompt(5000),
      image_urls: publicUrls(16),
      aspect_ratio: enumString(
        [
          "auto",
          "1:1",
          "16:9",
          "9:16",
          "4:3",
          "3:4",
          "3:2",
          "2:3",
          "5:4",
          "4:5",
          "21:9",
        ],
        { default: "auto" },
      ),
      resolution: enumString(["1K", "2K", "4K"], { default: "2K" }),
      output_format: enumString(["png", "jpeg"], { default: "png" }),
      expand_prompt: { type: "boolean" },
      seed: { type: "integer", minimum: 0 },
    },
  },
  Seedream55SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "ByteDance Seedream 5.5 generation and multi-reference editing (up to 10 references). Explicit aspect_ratio='auto' is rejected without image_urls or at 3K; background='transparent' requires output_format='png'. Base credits: 1K/1.5K = 28, 2K = 49, 3K = 110, plus +12 credits per item in image_urls.",
    properties: {
      prompt: { type: "string", minLength: 5, maxLength: 5000 },
      image_urls: publicUrls(10),
      aspect_ratio: enumString([
        "auto",
        "1:1",
        "4:3",
        "3:4",
        "16:9",
        "9:16",
        "2:3",
        "3:2",
        "21:9",
      ]),
      resolution: enumString(["1K", "1.5K", "2K", "3K"], { default: "2K" }),
      output_format: enumString(["png", "jpeg"], { default: "png" }),
      background: enumString(["auto", "transparent", "opaque"], {
        default: "auto",
      }),
    },
    allOf: [
      {
        not: {
          required: ["background", "output_format"],
          properties: {
            background: enumString(["transparent"]),
            output_format: enumString(["jpeg"]),
          },
        },
      },
      {
        not: {
          required: ["aspect_ratio"],
          properties: { aspect_ratio: enumString(["auto"]) },
          not: { required: ["image_urls"] },
        },
      },
      {
        not: {
          required: ["aspect_ratio", "resolution"],
          properties: {
            aspect_ratio: enumString(["auto"]),
            resolution: enumString(["3K"]),
          },
        },
      },
    ],
  },
  Seedream5LiteSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "ByteDance Seedream 5.0 Lite 2K/3K/4K generation and editing (up to 14 references). Flat 44 credits per image.",
    properties: {
      prompt: { type: "string", minLength: 4, maxLength: 2995 },
      image_urls: publicUrls(14),
      aspect_ratio: enumString(
        ["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"],
        { default: "1:1" },
      ),
      resolution: enumString(["2K", "3K", "4K"], { default: "2K" }),
      output_format: enumString(["jpeg", "png"], { default: "jpeg" }),
    },
  },
  Seedream5FlashSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "ByteDance Seedream 5.0 Flash fast 1K/1.5K/2K generation and editing (up to 10 references). Flat 25 credits per image.",
    properties: {
      prompt: { type: "string", minLength: 4, maxLength: 5000 },
      image_urls: publicUrls(10),
      aspect_ratio: enumString(
        ["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"],
        { default: "1:1" },
      ),
      resolution: enumString(["1K", "1.5K", "2K"], { default: "1K" }),
      output_format: enumString(["jpeg", "png"], { default: "jpeg" }),
    },
  },
  QwenImage30SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Alibaba Qwen Image 3.0 generation and editing (up to 5 references). Flat 30 credits per image at 1K and 2K.",
    properties: {
      prompt: charLimitedPrompt(4000),
      image_urls: httpOrDataImageUrls(5),
      aspect_ratio: enumString(
        ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3"],
        { default: "1:1" },
      ),
      resolution: enumString(["1K", "2K"], { default: "1K" }),
      negative_prompt: optionalText(1000),
      prompt_extend: { type: "boolean" },
    },
  },
  QwenImage30ProSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Alibaba Qwen Image 3.0 Pro flagship generation and editing (up to 5 references). Billed per image by resolution: 1K = 44, 2K = 88 credits.",
    properties: {
      prompt: charLimitedPrompt(4000),
      image_urls: httpOrDataImageUrls(5),
      aspect_ratio: enumString(
        ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3"],
        { default: "1:1" },
      ),
      resolution: enumString(["1K", "2K"], { default: "1K" }),
      negative_prompt: optionalText(1000),
      prompt_extend: { type: "boolean" },
    },
  },
  Wan27ImageSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Alibaba Wan 2.7 Image generation and multi-reference editing (up to 9 references). Flat 34 credits per image at 1K and 2K.",
    properties: {
      prompt: charLimitedPrompt(4000),
      image_urls: publicUrls(9),
      aspect_ratio: enumString(
        ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"],
        { default: "1:1" },
      ),
      resolution: enumString(["1K", "2K"], { default: "2K" }),
      negative_prompt: optionalText(1000),
      thinking_mode: { type: "boolean" },
      seed: { type: "integer", minimum: 0 },
    },
  },
  Wan27ImageProSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Alibaba Wan 2.7 Image Pro generation (1K/2K/4K) and multi-reference editing (1K/2K; 4K is rejected when image_urls is non-empty). Flat 84 credits per image.",
    properties: {
      prompt: charLimitedPrompt(4000),
      image_urls: publicUrls(9),
      aspect_ratio: enumString(
        ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"],
        { default: "1:1" },
      ),
      resolution: enumString(["1K", "2K", "4K"], { default: "2K" }),
      negative_prompt: optionalText(1000),
      thinking_mode: { type: "boolean" },
      seed: { type: "integer", minimum: 0 },
    },
    not: {
      required: ["image_urls", "resolution"],
      properties: {
        image_urls: { minItems: 1 },
        resolution: enumString(["4K"]),
      },
    },
  },
  ZImageTurboSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Alibaba Z-Image Turbo distilled text-to-image generation. Flat 6 credits per image.",
    properties: {
      prompt: charLimitedPrompt(1000),
      aspect_ratio: enumString(["1:1", "4:3", "3:4", "16:9", "9:16"], {
        default: "1:1",
      }),
    },
  },

  // === 26 New Video Models (Slices A, B, C) ===
  PixverseV6MaxSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "PixVerse V6 Max text-to-video and single-image image-to-video (aspect_ratio rejected on image-to-video). Billed per second by resolution and generate_audio.",
    properties: {
      prompt: charLimitedPrompt(5000),
      type: enumString(["text-to-video", "image-to-video"]),
      image_urls: publicUrls(1),
      aspect_ratio: enumString(
        ["16:9", "9:16", "4:3", "3:4", "1:1", "2:3", "3:2", "21:9"],
        { default: "16:9" },
      ),
      resolution: enumString(["360p", "540p", "720p", "1080p"], {
        default: "540p",
      }),
      duration: { type: "integer", minimum: 1, maximum: 15, default: 5 },
      generate_audio: { type: "boolean", default: false },
      seed: { type: "integer", minimum: 0, maximum: 2147483647 },
    },
  },
  GeminiOmni12FlashSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Google Gemini Omni 1.2 Flash video generation (3-15s, max 10s when last_frame_image is set; first/last frame mutually exclusive with image_urls). Billed per second by resolution: 360p = 31, 720p = 70, 1080p = 77, 4k = 170 credits/s.",
    properties: {
      prompt: charLimitedPrompt(20000),
      first_frame_image: publicUrl,
      last_frame_image: publicUrl,
      image_urls: publicUrls(6),
      aspect_ratio: enumString(["16:9", "9:16", "auto"], { default: "16:9" }),
      resolution: enumString(["360p", "720p", "1080p", "4k"], {
        default: "720p",
      }),
      duration: { type: "integer", minimum: 3, maximum: 15, default: 5 },
    },
  },
  GeminiOmniVideoSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Google Gemini Omni Video (4/6/8/10s, up to 7 reference images). Fixed per-video pricing by resolution and duration.",
    properties: {
      prompt: charLimitedPrompt(20000),
      image_urls: publicUrls(7),
      aspect_ratio: enumString(["16:9", "9:16"], { default: "16:9" }),
      resolution: enumString(["720p", "1080p", "4k"], { default: "720p" }),
      duration: { type: "integer", enum: [4, 6, 8, 10], default: 6 },
      seed: { type: "integer", minimum: 0 },
    },
  },
  MinimaxH3SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "MiniMax H3 video generation with stereo audio included (4-15s). Billed per second by resolution: 768p = 62, 2k = 100 credits/s.",
    properties: {
      prompt: charLimitedPrompt(5000),
      first_frame_image: publicUrl,
      last_frame_image: publicUrl,
      aspect_ratio: enumString(
        ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
        { default: "16:9" },
      ),
      resolution: enumString(["768p", "2k"], { default: "768p" }),
      duration: { type: "integer", minimum: 4, maximum: 15, default: 6 },
    },
  },
  Hailuo23SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt", "image_url"],
    description:
      "MiniMax Hailuo 2.3 image-to-video (duration=10 is rejected at 1080p). Fixed per-request pricing by mode, resolution, and duration.",
    properties: {
      prompt: charLimitedPrompt(3000),
      image_url: publicUrl,
      mode: enumString(["standard", "pro"], { default: "standard" }),
      resolution: enumString(["768p", "1080p"], { default: "768p" }),
      duration: { type: "integer", enum: [6, 10], default: 6 },
    },
    not: {
      required: ["resolution", "duration"],
      properties: {
        resolution: enumString(["1080p"]),
        duration: { type: "integer", enum: [10] },
      },
    },
  },
  MuseVideoSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Muse Video 720p generation with audio (2-10s, up to 9 references). Flat 5 credits/s.",
    properties: {
      prompt: charLimitedPrompt(5000),
      image_urls: publicUrls(9),
      aspect_ratio: enumString(
        ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"],
        { default: "auto" },
      ),
      duration: { type: "integer", minimum: 2, maximum: 10, default: 5 },
    },
  },
  Flux3VideoSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Black Forest Labs FLUX.3 Video (5-20s, up to 10 keyframe references). Billed per second by resolution: draft = 93, hd = 231, fhd = 370 credits/s.",
    properties: {
      prompt: charLimitedPrompt(5000),
      image_urls: publicUrls(10),
      aspect_ratio: enumString(
        ["auto", "21:9", "2:1", "16:9", "4:3", "1:1", "3:4", "9:16"],
        { default: "auto" },
      ),
      resolution: enumString(["draft", "hd", "fhd"], { default: "hd" }),
      duration: { type: "integer", minimum: 5, maximum: 20, default: 5 },
      generate_audio: { type: "boolean", default: true },
      safety_tolerance: { type: "integer", minimum: 0, maximum: 4 },
    },
  },
  Magi2SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Sand.ai Magi-2 1080p video generation (4-30s; first/last frame mutually exclusive with image_urls). Flat 124 credits/s.",
    properties: {
      prompt: charLimitedPrompt(5000),
      first_frame_image: publicUrl,
      last_frame_image: publicUrl,
      image_urls: publicUrls(5),
      aspect_ratio: enumString(
        ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "auto"],
        { default: "16:9" },
      ),
      duration: { type: "integer", minimum: 4, maximum: 30, default: 5 },
      generate_audio: { type: "boolean", default: true },
      seed: { type: "integer", minimum: 0 },
    },
  },
  SkyreelsV4SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Skywork SkyReels V4 video generation (3-15s). Billed per second by mode (fast/std) and resolution (480p/720p/1080p).",
    properties: {
      prompt: charLimitedPrompt(5000),
      mode: enumString(["fast", "std"], { default: "fast" }),
      first_frame_image: publicUrl,
      last_frame_image: publicUrl,
      aspect_ratio: enumString(["16:9", "9:16", "1:1", "4:3", "3:4"], {
        default: "16:9",
      }),
      resolution: enumString(["480p", "720p", "1080p"], { default: "720p" }),
      duration: { type: "integer", minimum: 3, maximum: 15, default: 5 },
      prompt_optimizer: { type: "boolean" },
    },
  },
  Seedance20SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "ByteDance Seedance 2.0 multimodal video generation (4-15s, up to 4k). Billed per second by resolution: 480p = 147, 720p = 316, 1080p = 785, 4k = 1600 credits/s.",
    properties: {
      prompt: { type: "string", minLength: 3, maxLength: 20000 },
      first_frame_image: publicUrl,
      last_frame_image: publicUrl,
      reference_image_urls: publicUrls(9),
      reference_audio_urls: publicUrls(3),
      aspect_ratio: enumString(
        ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "adaptive"],
        { default: "16:9" },
      ),
      resolution: enumString(["480p", "720p", "1080p", "4k"], {
        default: "720p",
      }),
      duration: { type: "integer", minimum: 4, maximum: 15, default: 5 },
      generate_audio: { type: "boolean", default: true },
    },
  },
  Seedance20FastSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "ByteDance Seedance 2.0 Fast video generation (4-15s, 480p/720p). Billed per second by resolution: 480p = 91, 720p = 191 credits/s.",
    properties: {
      prompt: { type: "string", minLength: 3, maxLength: 20000 },
      first_frame_image: publicUrl,
      last_frame_image: publicUrl,
      reference_image_urls: publicUrls(9),
      reference_audio_urls: publicUrls(3),
      aspect_ratio: enumString(
        ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "adaptive"],
        { default: "16:9" },
      ),
      resolution: enumString(["480p", "720p"], { default: "720p" }),
      duration: { type: "integer", minimum: 4, maximum: 15, default: 5 },
      generate_audio: { type: "boolean", default: true },
    },
  },
  Seedance25SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "ByteDance Seedance 2.5 flagship video generation (4-30s, up to 4k, mp4/mov). Billed per second by resolution: 480p = 216, 720p = 485, 1080p = 1216, 4k = 1931 credits/s.",
    properties: {
      prompt: { type: "string", minLength: 3, maxLength: 20000 },
      first_frame_image: publicUrl,
      last_frame_image: publicUrl,
      reference_image_urls: publicUrls(30),
      reference_audio_urls: publicUrls(10),
      aspect_ratio: enumString(
        ["adaptive", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
        { default: "adaptive" },
      ),
      resolution: enumString(["480p", "720p", "1080p", "4k"], {
        default: "720p",
      }),
      duration: { type: "integer", minimum: 4, maximum: 30, default: 5 },
      generate_audio: { type: "boolean", default: true },
      output_format: enumString(["mp4", "mov"], { default: "mp4" }),
    },
  },
  Seedance25FlashSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "ByteDance Seedance 2.5 Flash video generation (4-30s, 480p/720p). Billed per second by resolution: 480p = 143, 720p = 316 credits/s.",
    properties: {
      prompt: { type: "string", minLength: 3, maxLength: 20000 },
      first_frame_image: publicUrl,
      last_frame_image: publicUrl,
      reference_image_urls: publicUrls(10),
      reference_audio_urls: publicUrls(5),
      aspect_ratio: enumString(
        ["adaptive", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
        { default: "adaptive" },
      ),
      resolution: enumString(["480p", "720p"], { default: "720p" }),
      duration: { type: "integer", minimum: 4, maximum: 30, default: 5 },
      generate_audio: { type: "boolean", default: true },
      output_format: enumString(["mp4", "mov"], { default: "mp4" }),
    },
  },
  KlingV4SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Kuaishou Kling v4 video generation (3-30s, SDR/HDR up to 4k; hdr rejected at 720p). Billed per second by resolution and dynamic_range.",
    properties: {
      prompt: charLimitedPrompt(8000),
      first_frame_image: publicUrl,
      keyframe_urls: publicUrls(8),
      last_frame_image: publicUrl,
      reference_image_urls: publicUrls(10),
      aspect_ratio: enumString(
        ["16:9", "9:16", "1:1", "21:9", "4:3", "3:4", "auto"],
        { default: "16:9" },
      ),
      resolution: enumString(["720p", "1080p", "4k"], { default: "720p" }),
      dynamic_range: enumString(["sdr", "hdr"], { default: "sdr" }),
      duration: { type: "integer", minimum: 3, maximum: 30, default: 5 },
    },
    not: {
      required: ["dynamic_range"],
      properties: {
        resolution: enumString(["720p"]),
        dynamic_range: enumString(["hdr"]),
      },
    },
  },
  KlingV4FlashSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Kuaishou Kling v4 Flash 720p video generation (3-20s). Flat 132 credits/s.",
    properties: {
      prompt: charLimitedPrompt(8000),
      first_frame_image: publicUrl,
      reference_image_urls: publicUrls(10),
      aspect_ratio: enumString(
        ["16:9", "9:16", "1:1", "21:9", "4:3", "3:4", "auto"],
        { default: "16:9" },
      ),
      duration: { type: "integer", minimum: 3, maximum: 20, default: 5 },
    },
  },
  KlingVideoO1SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Kuaishou Kling Video O1 generation (5 or 10s). Billed per second by resolution: 720p = 130, 1080p = 173 credits/s.",
    properties: {
      prompt: charLimitedPrompt(2500),
      first_frame_image: publicUrl,
      last_frame_image: publicUrl,
      reference_image_urls: publicUrls(7),
      aspect_ratio: enumString(["16:9", "9:16", "1:1"], { default: "16:9" }),
      resolution: enumString(["720p", "1080p"], { default: "720p" }),
      duration: { type: "integer", enum: [5, 10], default: 5 },
    },
  },
  LTX25ProSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Lightricks LTX 2.5 Pro text/image-to-video with native audio (6/8/10s, up to 50 fps). Billed per second by resolution: 720p = 111, 1080p = 157 credits/s.",
    properties: {
      prompt: charLimitedPrompt(5000),
      image_url: publicUrl,
      aspect_ratio: enumString(["16:9", "9:16", "1:1", "3:2", "2:3"], {
        default: "16:9",
      }),
      resolution: enumString(["720p", "1080p"], { default: "1080p" }),
      duration: { type: "integer", enum: [6, 8, 10], default: 6 },
      fps: { type: "integer", enum: [24, 25, 48, 50], default: 24 },
      seed: { type: "integer", minimum: 0 },
    },
  },
  LTX25FastSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Lightricks LTX 2.5 Fast text/image/audio-to-video (6-20s; max 10s at 1440p or fps>=48). Billed per second by resolution: 720p = 84, 1080p = 120, 1440p = 176 credits/s.",
    properties: {
      prompt: charLimitedPrompt(5000),
      image_url: publicUrl,
      audio_url: publicUrl,
      aspect_ratio: enumString(["16:9", "9:16", "1:1", "3:2", "2:3"], {
        default: "16:9",
      }),
      resolution: enumString(["720p", "1080p", "1440p"], { default: "1080p" }),
      duration: {
        type: "integer",
        enum: [6, 8, 10, 12, 14, 16, 18, 20],
        default: 6,
      },
      fps: { type: "integer", enum: [24, 25, 48, 50], default: 24 },
      seed: { type: "integer", minimum: 0 },
    },
  },
  Wan30SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Alibaba Wan 3.0 multimodal video generation (2-30s). Billed per second by resolution: 480p = 65, 720p = 129, 1080p = 257 credits/s.",
    properties: {
      prompt: charLimitedPrompt(20000),
      first_frame_image: publicUrl,
      last_frame_image: publicUrl,
      reference_image_urls: publicUrls(10),
      reference_audio_urls: publicUrls(5),
      aspect_ratio: enumString(
        ["adaptive", "16:9", "9:16", "1:1", "4:3", "3:4"],
        { default: "adaptive" },
      ),
      resolution: enumString(["480p", "720p", "1080p"], { default: "720p" }),
      duration: { type: "integer", minimum: 2, maximum: 30, default: 5 },
      generate_audio: { type: "boolean", default: true },
      seed: { type: "integer", minimum: 0, maximum: 2147483647 },
    },
  },
  Wan30PrimeSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Alibaba Wan 3.0 Prime flagship video generation (2-30s). Billed per second by resolution: 480p = 97, 720p = 194, 1080p = 388 credits/s.",
    properties: {
      prompt: charLimitedPrompt(20000),
      first_frame_image: publicUrl,
      last_frame_image: publicUrl,
      reference_image_urls: publicUrls(10),
      reference_audio_urls: publicUrls(5),
      aspect_ratio: enumString(
        ["adaptive", "16:9", "9:16", "1:1", "4:3", "3:4"],
        { default: "adaptive" },
      ),
      resolution: enumString(["480p", "720p", "1080p"], { default: "720p" }),
      duration: { type: "integer", minimum: 2, maximum: 30, default: 5 },
      generate_audio: { type: "boolean", default: true },
      seed: { type: "integer", minimum: 0, maximum: 2147483647 },
    },
  },
  Wan27SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Alibaba Wan 2.7 text, image, and reference video generation (2-15s, max 10s with reference_image_urls). Billed per second by resolution: 720p = 124, 1080p = 185 credits/s.",
    properties: {
      prompt: charLimitedPrompt(5000),
      first_frame_image: publicUrl,
      last_frame_image: publicUrl,
      reference_image_urls: publicUrls(5),
      audio_url: publicUrl,
      aspect_ratio: enumString(["16:9", "9:16", "1:1", "4:3", "3:4"], {
        default: "16:9",
      }),
      resolution: enumString(["720p", "1080p"], { default: "720p" }),
      duration: { type: "integer", minimum: 2, maximum: 15, default: 5 },
      negative_prompt: optionalText(500),
      prompt_extend: { type: "boolean" },
      seed: { type: "integer", minimum: 0 },
    },
  },
  Wan22SpeechToVideoSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt", "image_url", "audio_url"],
    description:
      "Alibaba Wan 2.2 Speech-to-Video portrait animation from speech audio (3-7s). Billed per second by resolution: 480p = 93, 580p = 139, 720p = 185 credits/s.",
    properties: {
      prompt: charLimitedPrompt(2000),
      image_url: publicUrl,
      audio_url: publicUrl,
      resolution: enumString(["480p", "580p", "720p"], { default: "480p" }),
      duration: { type: "integer", minimum: 3, maximum: 7, default: 5 },
      negative_prompt: optionalText(500),
      seed: { type: "integer", minimum: 0 },
    },
  },
  Happyhorse11SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Alibaba HappyHorse 1.1 text, image, and reference video generation (3-15s). Billed per second by resolution: 720p = 174, 1080p = 224 credits/s.",
    properties: {
      prompt: charLimitedPrompt(2500),
      image_url: publicUrl,
      reference_image_urls: publicUrls(9),
      aspect_ratio: enumString(
        ["16:9", "9:16", "1:1", "4:3", "3:4", "4:5", "5:4", "21:9", "9:21"],
        { default: "16:9" },
      ),
      resolution: enumString(["720p", "1080p"], { default: "720p" }),
      duration: { type: "integer", minimum: 3, maximum: 15, default: 5 },
    },
    allOf: [
      disallowPropertyGroupsTogether(["image_url"], ["reference_image_urls"]),
    ],
  },
  ViduQ4SubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Vidu Q4 image-to-video and reference-to-video (requires either image_url or 1-15 reference_image_urls, mutually exclusive; 3-16s, up to 4k). Billed per second by resolution: 540p = 56, 720p = 117, 1080p = 148, 2k = 234, 4k = 480 credits/s.",
    properties: {
      prompt: charLimitedPrompt(5000),
      image_url: publicUrl,
      reference_image_urls: publicUrls(15),
      reference_audio_urls: publicUrls(3),
      aspect_ratio: enumString(["16:9", "9:16", "1:1", "4:3", "3:4"], {
        default: "16:9",
      }),
      resolution: enumString(["540p", "720p", "1080p", "2k", "4k"], {
        default: "720p",
      }),
      duration: { type: "integer", minimum: 3, maximum: 16, default: 5 },
      generate_audio: { type: "boolean", default: true },
    },
    oneOf: [
      hasProperty("image_url"),
      {
        required: ["reference_image_urls"],
        properties: { reference_image_urls: { minItems: 1 } },
      },
    ],
    allOf: [
      disallowPropertyGroupsTogether(["image_url"], ["reference_image_urls"]),
    ],
  },
  ViduQ3ProSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Vidu Q3 Pro text/image-to-video (1-16s, aspect_ratio rejected when image_urls is set). Billed per second by resolution: 540p = 108, 720p = 231, 1080p = 247 credits/s.",
    properties: {
      prompt: charLimitedPrompt(5000),
      image_urls: publicUrls(2),
      aspect_ratio: enumString(["16:9", "9:16", "4:3", "3:4", "1:1"], {
        default: "16:9",
      }),
      resolution: enumString(["540p", "720p", "1080p"], { default: "720p" }),
      duration: { type: "integer", minimum: 1, maximum: 16, default: 5 },
      generate_audio: { type: "boolean", default: true },
      seed: { type: "integer", minimum: 0 },
    },
  },
  ViduQ3TurboSubmitRequest: {
    type: "object",
    additionalProperties: false,
    required: ["prompt"],
    description:
      "Vidu Q3 Turbo fast text/image-to-video (1-16s, aspect_ratio rejected when image_urls is set). Billed per second by resolution: 540p = 54, 720p = 93, 1080p = 100 credits/s.",
    properties: {
      prompt: charLimitedPrompt(5000),
      image_urls: publicUrls(2),
      aspect_ratio: enumString(["16:9", "9:16", "4:3", "3:4", "1:1"], {
        default: "16:9",
      }),
      resolution: enumString(["540p", "720p", "1080p"], { default: "720p" }),
      duration: { type: "integer", minimum: 1, maximum: 16, default: 5 },
      generate_audio: { type: "boolean", default: true },
      seed: { type: "integer", minimum: 0 },
    },
  },
});

const errorResponse = (description) => ({
  description,
  content: jsonContent(ref("ErrorResponse")),
});
const rateLimitResponse = {
  ...errorResponse("Rate limited"),
  headers: {
    "Retry-After": {
      description: "Retry delay in seconds (standard HTTP header).",
      schema: { type: "integer", minimum: 0 },
    },
    "X-Retry-After": {
      description: "Retry delay in seconds.",
      schema: { type: "integer", minimum: 0 },
    },
  },
};
const idempotencyKeyParameter = {
  name: "Idempotency-Key",
  in: "header",
  required: false,
  description:
    "Optional unique key (max 128 chars) to safely deduplicate retries for 24 hours without double-charging.",
  schema: { type: "string", maxLength: 128 },
};
const submitResponses = {
  200: {
    description: "Task accepted",
    content: jsonContent(ref("TaskSubmitResponse")),
  },
  400: errorResponse("Malformed JSON or binding validation error"),
  401: errorResponse("Missing, invalid, or revoked API key"),
  402: errorResponse("Insufficient credits"),
  409: errorResponse(
    "Idempotency-Key conflict or concurrent request with the same key in progress",
  ),
  413: errorResponse("Request body exceeds the configured limit"),
  422: errorResponse("Model-specific validation or safety policy error"),
  429: rateLimitResponse,
  500: errorResponse("Internal or upstream submission error"),
  503: errorResponse("Service or model temporarily unavailable"),
};

const operationIdForModel = (modelKey) =>
  `submit${modelKey
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join("")}Task`;

const submitOperation = ({ modelKey, title, tag, schema, example }) => ({
  post: {
    operationId: operationIdForModel(modelKey),
    summary: `Submit ${title} task`,
    description:
      "Creates one asynchronous paid task. Save data.task_id and poll GET /api/v1/task/{task_id} or POST /api/v1/task/status. Include Idempotency-Key to safely deduplicate retries.",
    tags: [tag],
    security: [{ bearerAuth: [] }],
    parameters: [idempotencyKeyParameter],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: ref(schema),
          ...(example ? { example } : {}),
        },
      },
    },
    responses: submitResponses,
  },
});

api.paths ??= {};
for (const modelKey of retiredModelKeys) {
  delete api.paths[`/api/v1/task/submit/${modelKey}`];
}
for (const model of publicModels) {
  api.paths[`/api/v1/task/submit/${model.modelKey}`] = submitOperation(model);
}

const musicActionNames = musicActions.map(({ action }) => action);
api.paths["/api/v1/music/{action}"] = {
  post: {
    operationId: "submitMusicAction",
    summary: "Submit Suno music action",
    description:
      "Creates one asynchronous paid suno task for the action in the path. Each action accepts only its own fields (MusicActionRequest x-wizzx-music-actions). Save data.task_id and poll the status endpoint; finished tasks return result. Do not automatically retry an ambiguous submit.",
    tags: ["Audio generation"],
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: "action",
        in: "path",
        required: true,
        description:
          "Music action. Unknown actions return 404 music_action_not_found.",
        schema: enumString(musicActionNames),
      },
      idempotencyKeyParameter,
    ],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: ref("MusicActionRequest"),
          examples: Object.fromEntries(
            musicActions.map(({ action, example }) => [
              action,
              { summary: action, value: example },
            ]),
          ),
        },
      },
    },
    responses: {
      ...submitResponses,
      404: errorResponse("Unknown music action (music_action_not_found)"),
      422: errorResponse(
        "Field not accepted by the action, mode or range violation, or unusable source task",
      ),
    },
  },
};

api.paths["/pricing"] = {
  get: {
    operationId: "getPublicPricing",
    summary: "List public models and current pricing",
    tags: ["Discovery"],
    security: [],
    parameters: [
      {
        name: "locale",
        in: "query",
        required: false,
        description:
          "Optional locale for billing notes ('en' by default, 'zh' for Simplified Chinese).",
        schema: enumString(["en", "zh"], { default: "en" }),
      },
    ],
    responses: {
      200: {
        description: "Current public pricing catalog",
        content: jsonContent(ref("PricingResponse")),
      },
      500: errorResponse("Internal server error"),
    },
  },
};

api.paths["/v1/models"] = {
  get: {
    operationId: "listPublicModels",
    summary: "List public models (OpenAI-compatible)",
    tags: ["Discovery"],
    security: [],
    parameters: [
      {
        name: "locale",
        in: "query",
        required: false,
        schema: enumString(["en", "zh"], { default: "en" }),
      },
    ],
    responses: {
      200: {
        description: "OpenAI-compatible list of public Wizzx models",
        content: jsonContent(ref("OpenAIModelListResponse")),
      },
      500: errorResponse("Internal server error"),
    },
  },
};

api.paths["/pricing/metrics"] = {
  get: {
    operationId: "getPublicPricingMetrics",
    summary: "Get rolling 24h public model reliability and latency metrics",
    tags: ["Discovery"],
    security: [],
    responses: {
      200: {
        description: "24-hour settled task reliability and average latency per model",
        content: jsonContent(ref("PricingMetricsResponse")),
      },
      500: errorResponse("Internal server error"),
    },
  },
};

api.paths["/api/v1/credits/balance"] = {
  get: {
    operationId: "getCreditBalance",
    summary: "Get current credit balance",
    tags: ["Credits"],
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Current balance",
        content: jsonContent(ref("CreditBalanceResponse")),
      },
      401: errorResponse("Missing, invalid, or revoked API key"),
      429: rateLimitResponse,
      500: errorResponse("Internal server error"),
    },
  },
};

api.paths["/api/v1/task/{task_id}"] = {
  get: {
    operationId: "getTaskById",
    summary: "Get task status by ID",
    description:
      "RESTful read of task state for the authenticated task owner. Poll the same task_id; never create a replacement task automatically.",
    tags: ["Tasks"],
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: "task_id",
        in: "path",
        required: true,
        description: "Wizzx task ID returned by submit.",
        schema: { type: "string", format: "uuid" },
      },
    ],
    responses: {
      200: {
        description: "Current task state",
        content: jsonContent(ref("TaskStatusResponse")),
      },
      400: errorResponse("Missing task_id"),
      401: errorResponse("Missing, invalid, or revoked API key"),
      404: errorResponse("Task not found for the authenticated owner"),
      429: rateLimitResponse,
      500: errorResponse("Internal server error"),
      503: errorResponse("Service temporarily unavailable"),
    },
  },
};

api.paths["/api/v1/task/status"] = {
  post: {
    operationId: "getTaskStatus",
    summary: "Query task status",
    description:
      "Pure database read for the authenticated task owner. Poll the same task_id; never create a replacement task automatically.",
    tags: ["Tasks"],
    security: [{ bearerAuth: [] }],
    requestBody: {
      required: true,
      content: jsonContent(ref("TaskStatusRequest")),
    },
    responses: {
      200: {
        description: "Current task state",
        content: jsonContent(ref("TaskStatusResponse")),
      },
      400: errorResponse("Malformed JSON or missing task_id"),
      401: errorResponse("Missing, invalid, or revoked API key"),
      404: errorResponse("Task not found for the authenticated owner"),
      413: errorResponse("Request body exceeds the configured limit"),
      429: rateLimitResponse,
      500: errorResponse("Internal server error"),
      503: errorResponse("Service temporarily unavailable"),
    },
  },
};

const publicSubmitPaths = new Set(
  publicModels.map((model) => `/api/v1/task/submit/${model.modelKey}`),
);
const legacySubmitPaths = new Set(
  legacyModelKeys.map((modelKey) => `/api/v1/task/submit/${modelKey}`),
);
const knownSubmitPaths = new Set([...publicSubmitPaths, ...legacySubmitPaths]);
for (const path of Object.keys(api.paths)) {
  if (path.startsWith("/api/v1/task/submit/") && !knownSubmitPaths.has(path)) {
    throw new Error(`Unexpected submit path in OpenAPI: ${path}`);
  }
}
for (const path of legacySubmitPaths) {
  const pathItem = api.paths[path];
  if (!pathItem) {
    throw new Error(`Missing explicitly retained legacy submit path: ${path}`);
  }
  const operation = pathItem.post;
  if (!operation) {
    throw new Error(`Missing POST operation for legacy submit path: ${path}`);
  }
  const modelKey = path.split("/").at(-1);
  operation.operationId ??= operationIdForModel(modelKey);
  operation.deprecated = true;
  operation.tags = ["Legacy models"];
  operation.description =
    "Compatibility-only endpoint hidden from /pricing. Do not select it automatically for new integrations.";
  operation.responses = submitResponses;
}

// wan-2-6 stays a hidden legacy model; since 2026-09-30 it only offers 720p.
const wan26Schema = api.components.schemas.Wan26SubmitRequest;
if (wan26Schema?.properties?.resolution) {
  wan26Schema.properties.resolution = enumString(["720p"], {
    default: "720p",
    description:
      "Only 720p is offered (97 credits/s). 1080p is no longer available.",
  });
}
const wan26Examples =
  api.paths["/api/v1/task/submit/wan-2-6"]?.post?.requestBody?.content?.[
    "application/json"
  ]?.examples ?? {};
for (const example of Object.values(wan26Examples)) {
  if (example?.value?.resolution) example.value.resolution = "720p";
}

const obsoleteSchemas = [
  "ElevenLabsTTSRequest",
  "ElevenLabsTTSResponse",
  "ElevenLabsTTSTurboResponse",
  "Flux2SubmitResponse",
  "FluxKontextSubmitResponse",
  "KlingSubmitResponse",
  "NanoBananaProSubmitResponse",
  "NanoBananaSubmitResponse",
  "Seedance15ProSubmitResponse",
  "SeedanceSubmitResponse",
  "SeedreamSubmitResponse",
  "Veo3SubmitResponse",
  "VirtualTryOnSubmitResponse",
  "Wan22AnimateMoveResponse",
  "Wan25SubmitResponse",
  "Wan26SubmitResponse",
  "CreditPricing",
  "RunwayGen3SubmitRequest",
  "Seedance15ProSubmitRequest",
];
for (const schemaName of obsoleteSchemas) {
  delete api.components.schemas[schemaName];
}

await writeFile(openapiPath, `${JSON.stringify(api, null, 2)}\n`);
