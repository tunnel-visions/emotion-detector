/**
 * text-stage-mapping.ts —— 从 1,749 条精标 ACG 演出语料蒸馏的文本与舞台/TTS 映射表（v1.1）。
 * 由离线语料蒸馏脚本自动生成，零外部依赖。
 */

export type StageTextType =
  | 'dialogue'
  | 'thought'
  | 'human_sfx'
  | 'object_sfx'
  | 'silence'
  | 'action';

export type SpeechRateTier = 'very_slow' | 'slow' | 'normal' | 'fast' | 'very_fast';

export interface SpeechRatePreset {
  index: number;
  stage_reveal_speed: number;
  char_interval_ms: number;
  tts_speed_ref: number;
}

export interface EmotionMappingEntry {
  count: number;
  ratio: number;
  default_speech_rate: SpeechRateTier;
  mean_rate_index: number;
  speech_rate_clamp: [SpeechRateTier, SpeechRateTier];
  speech_rate_dist: Record<SpeechRateTier, number>;
  blush_prior: number;
  blush_default: 0 | 1;
  compatible_emotions: string[];
  conflict_emotions: string[];
}

export interface PersonaEmotionRateOverride {
  n: number;
  default_speech_rate: SpeechRateTier;
  mean_rate_index: number;
  speech_rate_clamp: [SpeechRateTier, SpeechRateTier];
}

export interface PersonaIdBaseline {
  count: number;
  mean_rate_index: number;
  rate_offset_from_global: number;
  default_rate_bias_tier: -1 | 0 | 1;
  blush_rate: number;
  top_emotions: string[];
  emotion_rate_overrides: Record<string, PersonaEmotionRateOverride>;
}

export interface TextStageMappingData {
  meta: {
    schema_version: string;
    source_file?: string;
    total_segments: number;
    vocal_segments_for_rate: number;
    global_mean_rate_index: number;
    distilled_eval_5fold_scene_cv: Record<string, number>;
  };
  text_type_routing: {
    counts_in_corpus: Record<string, number>;
    types: Record<StageTextType, {
      description: string;
      stage_box: string;
      lip_sync: boolean;
      needs_speech_rate: boolean;
      tts_eligible: boolean | string;
      tts_hint?: string;
      default_pause_ms?: number;
      sfx_channel: string | null;
    }>;
    sfx_detection: {
      object_sfx_tokens: string[];
      human_sfx_chars: string;
      human_sfx_multi_tokens: string[];
      human_context_cues_regex: string;
      object_context_cues_regex: string;
    };
  };
  speech_rate_scale: {
    tiers: SpeechRateTier[];
    presets: Record<SpeechRateTier, SpeechRatePreset>;
    punctuation_pause_ms: Record<string, number>;
  };
  emotion_mapping: Record<string, EmotionMappingEntry>;
  persona_id_baselines: Record<string, PersonaIdBaseline>;
  persona_folder_baselines: Record<string, {
    persona_id: string;
    count: number;
    mean_rate_index: number;
    rate_offset_from_global: number;
    blush_rate: number;
  }>;
  blush_rules: {
    strong_positive_emotions: string[];
    strong_negative_emotions: string[];
    cue_groups: Record<string, { pattern: string; matched: number; blush_1_precision: number }>;
    physiological_exclusions_regex: string;
    sandwich_debounce: {
      enabled: boolean;
      empirical_1_x_1_rate: number;
      empirical_0_x_0_rate: number;
      protect_emotions: string[];
    };
  };
  sequence_smoothing: {
    turn_boundary_regex: string;
    turn_continuity_decay: number;
    recommended_emotion_viterbi_lambda: number;
    recommended_rate_viterbi_lambda: number;
    emotion_transition_log_probs: Record<string, Record<string, number>>;
    rate_transition_log_probs: Record<SpeechRateTier, Record<SpeechRateTier, number>>;
  };
  speech_rate_model: {
    type: string;
    action_tempo_regexes: {
      slow: string;
      very_slow: string;
      fast: string;
      very_fast: string;
      stutter: string;
    };
    weights_by_tier: Record<SpeechRateTier, Record<string, number>>;
  };
}

export const TEXT_STAGE_MAPPING: TextStageMappingData = {
  "meta": {
    "schema_version": "1.1",
    "source_file": "segments_annotated.jsonl",
    "total_segments": 1749,
    "vocal_segments_for_rate": 1454,
    "global_mean_rate_index": 1.646,
    "distilled_eval_5fold_scene_cv": {
      "blush_raw_accuracy": 0.8559,
      "blush_sandwich_smoothed_accuracy": 0.8662,
      "speech_rate_exact_accuracy": 0.6582,
      "speech_rate_within_1_tier_accuracy": 0.9498,
      "speech_rate_viterbi_exact_accuracy": 0.6602,
      "speech_rate_viterbi_within_1_tier_accuracy": 0.9519
    }
  },
  "text_type_routing": {
    "counts_in_corpus": {
      "dialogue": 954,
      "thought": 404,
      "human_sfx": 96,
      "action": 285,
      "object_sfx": 7,
      "silence": 3
    },
    "types": {
      "dialogue": {
        "description": "正常角色口播台词",
        "stage_box": "normal",
        "lip_sync": true,
        "needs_speech_rate": true,
        "tts_eligible": true,
        "sfx_channel": null
      },
      "thought": {
        "description": "角色内心独白「…」",
        "stage_box": "thought_italic",
        "lip_sync": false,
        "needs_speech_rate": true,
        "tts_eligible": true,
        "tts_hint": "inner_monologue_reverb",
        "sfx_channel": null
      },
      "human_sfx": {
        "description": "人声拟声词/气息/叹词/吞咽声",
        "stage_box": "normal",
        "lip_sync": true,
        "needs_speech_rate": true,
        "tts_eligible": "conditional_vocal_or_clip",
        "sfx_channel": "human_vocalization"
      },
      "object_sfx": {
        "description": "物品/环境拟声词",
        "stage_box": "sfx_emphasis",
        "lip_sync": false,
        "needs_speech_rate": false,
        "tts_eligible": false,
        "sfx_channel": "environment_sfx"
      },
      "silence": {
        "description": "纯省略号沉默（……）",
        "stage_box": "normal",
        "lip_sync": false,
        "needs_speech_rate": false,
        "tts_eligible": false,
        "default_pause_ms": 650,
        "sfx_channel": null
      },
      "action": {
        "description": "纯动作/环境描写（…）",
        "stage_box": "narration",
        "lip_sync": false,
        "needs_speech_rate": false,
        "tts_eligible": false,
        "sfx_channel": null
      }
    },
    "sfx_detection": {
      "object_sfx_tokens": [
        "咚",
        "砰",
        "啪",
        "咔",
        "嚓",
        "哒",
        "咔哒",
        "咔嚓",
        "哐",
        "哐当",
        "咣",
        "咣当",
        "叮",
        "叮咚",
        "叮当",
        "嗡",
        "沙啦",
        "哗啦",
        "嘶啦",
        "嘶啦咔嚓",
        "嗒",
        "啪嗒",
        "滴答",
        "咯吱",
        "嘎吱",
        "刷",
        "唰",
        "嘭",
        "轰",
        "轰隆",
        "哗"
      ],
      "human_sfx_chars": "呀呃呐呜呵呼咕咦咯咳哇哈哎哦哼唔啊啾喂喔喵嗯嗷嘘嘶嘻嘿噗噢姆诶",
      "human_sfx_multi_tokens": [
        "咕咚",
        "唔姆",
        "唔嗯",
        "哈啊",
        "唔啊",
        "嘶哈",
        "呼呼",
        "哼哼",
        "呜呜",
        "呜哇",
        "呀啊"
      ],
      "human_context_cues_regex": "喉咙|喉间|吞咽|咽了口|抽气|吸气|吐气|呼气|喘息|咬|唇|舌|口腔|烫|鼻音|轻呼|低哼|呜咽|哽咽",
      "object_context_cues_regex": "提示音|灯管|走廊|铁门|门锁|锁舌|金属|薯片|包装|撕开|耳环|发箍|电梯|撞击|旋身抬腿|地板|桌面|玻璃|碎裂|快门"
    }
  },
  "speech_rate_scale": {
    "tiers": [
      "very_slow",
      "slow",
      "normal",
      "fast",
      "very_fast"
    ],
    "presets": {
      "very_slow": {
        "index": 0,
        "stage_reveal_speed": 0.65,
        "char_interval_ms": 69,
        "tts_speed_ref": 0.75
      },
      "slow": {
        "index": 1,
        "stage_reveal_speed": 0.82,
        "char_interval_ms": 55,
        "tts_speed_ref": 0.88
      },
      "normal": {
        "index": 2,
        "stage_reveal_speed": 1.0,
        "char_interval_ms": 45,
        "tts_speed_ref": 1.0
      },
      "fast": {
        "index": 3,
        "stage_reveal_speed": 1.22,
        "char_interval_ms": 37,
        "tts_speed_ref": 1.12
      },
      "very_fast": {
        "index": 4,
        "stage_reveal_speed": 1.45,
        "char_interval_ms": 31,
        "tts_speed_ref": 1.25
      }
    },
    "punctuation_pause_ms": {
      "……": 280,
      "——": 180,
      "。": 220,
      "！": 200,
      "？": 200,
      "；": 160,
      "，": 110,
      "、": 85
    }
  },
  "emotion_mapping": {
    "高兴·大笑": {
      "count": 100,
      "ratio": 0.0572,
      "default_speech_rate": "fast",
      "mean_rate_index": 2.756,
      "speech_rate_clamp": [
        "normal",
        "very_fast"
      ],
      "speech_rate_dist": {
        "very_slow": 0,
        "slow": 2,
        "normal": 22,
        "fast": 52,
        "very_fast": 6
      },
      "blush_prior": 0.08,
      "blush_default": 0,
      "compatible_emotions": [
        "高兴·大笑",
        "温柔·微笑",
        "调侃·坏笑",
        "亲密·恋慕",
        "惊讶·震惊"
      ],
      "conflict_emotions": [
        "悲伤·沮丧",
        "生气·不悦",
        "发呆·无表情",
        "焦急·紧张"
      ]
    },
    "温柔·微笑": {
      "count": 207,
      "ratio": 0.1184,
      "default_speech_rate": "slow",
      "mean_rate_index": 1.437,
      "speech_rate_clamp": [
        "slow",
        "normal"
      ],
      "speech_rate_dist": {
        "very_slow": 8,
        "slow": 82,
        "normal": 73,
        "fast": 4,
        "very_fast": 0
      },
      "blush_prior": 0.135,
      "blush_default": 0,
      "compatible_emotions": [
        "温柔·微笑",
        "亲密·恋慕",
        "高兴·大笑",
        "无奈·苦笑",
        "调侃·坏笑",
        "思考·认真"
      ],
      "conflict_emotions": [
        "生气·不悦",
        "惊讶·震惊",
        "焦急·紧张"
      ]
    },
    "害羞·羞耻": {
      "count": 259,
      "ratio": 0.1481,
      "default_speech_rate": "fast",
      "mean_rate_index": 1.836,
      "speech_rate_clamp": [
        "very_slow",
        "very_fast"
      ],
      "speech_rate_dist": {
        "very_slow": 51,
        "slow": 57,
        "normal": 28,
        "fast": 84,
        "very_fast": 18
      },
      "blush_prior": 0.996,
      "blush_default": 1,
      "compatible_emotions": [
        "害羞·羞耻",
        "亲密·恋慕",
        "焦急·紧张",
        "惊讶·震惊",
        "生气·不悦",
        "困惑·为难"
      ],
      "conflict_emotions": [
        "发呆·无表情",
        "思考·认真",
        "悲伤·沮丧"
      ]
    },
    "困惑·为难": {
      "count": 40,
      "ratio": 0.0229,
      "default_speech_rate": "normal",
      "mean_rate_index": 1.472,
      "speech_rate_clamp": [
        "very_slow",
        "normal"
      ],
      "speech_rate_dist": {
        "very_slow": 3,
        "slow": 15,
        "normal": 16,
        "fast": 2,
        "very_fast": 0
      },
      "blush_prior": 0.15,
      "blush_default": 0,
      "compatible_emotions": [
        "困惑·为难",
        "思考·认真",
        "无奈·苦笑",
        "焦急·紧张",
        "惊讶·震惊",
        "害羞·羞耻"
      ],
      "conflict_emotions": [
        "高兴·大笑",
        "亲密·恋慕"
      ]
    },
    "焦急·紧张": {
      "count": 133,
      "ratio": 0.076,
      "default_speech_rate": "fast",
      "mean_rate_index": 2.383,
      "speech_rate_clamp": [
        "very_slow",
        "very_fast"
      ],
      "speech_rate_dist": {
        "very_slow": 13,
        "slow": 16,
        "normal": 11,
        "fast": 51,
        "very_fast": 16
      },
      "blush_prior": 0.241,
      "blush_default": 0,
      "compatible_emotions": [
        "焦急·紧张",
        "惊讶·震惊",
        "害羞·羞耻",
        "困惑·为难",
        "生气·不悦",
        "悲伤·沮丧"
      ],
      "conflict_emotions": [
        "高兴·大笑",
        "发呆·无表情",
        "温柔·微笑"
      ]
    },
    "生气·不悦": {
      "count": 135,
      "ratio": 0.0772,
      "default_speech_rate": "normal",
      "mean_rate_index": 2.132,
      "speech_rate_clamp": [
        "slow",
        "very_fast"
      ],
      "speech_rate_dist": {
        "very_slow": 1,
        "slow": 30,
        "normal": 49,
        "fast": 34,
        "very_fast": 7
      },
      "blush_prior": 0.081,
      "blush_default": 0,
      "compatible_emotions": [
        "生气·不悦",
        "害羞·羞耻",
        "焦急·紧张",
        "调侃·坏笑",
        "无奈·苦笑"
      ],
      "conflict_emotions": [
        "高兴·大笑",
        "温柔·微笑",
        "亲密·恋慕",
        "发呆·无表情"
      ]
    },
    "悲伤·沮丧": {
      "count": 90,
      "ratio": 0.0515,
      "default_speech_rate": "slow",
      "mean_rate_index": 0.69,
      "speech_rate_clamp": [
        "very_slow",
        "normal"
      ],
      "speech_rate_dist": {
        "very_slow": 31,
        "slow": 35,
        "normal": 2,
        "fast": 2,
        "very_fast": 1
      },
      "blush_prior": 0.1,
      "blush_default": 0,
      "compatible_emotions": [
        "悲伤·沮丧",
        "无奈·苦笑",
        "发呆·无表情",
        "焦急·紧张",
        "亲密·恋慕"
      ],
      "conflict_emotions": [
        "高兴·大笑",
        "调侃·坏笑"
      ]
    },
    "惊讶·震惊": {
      "count": 113,
      "ratio": 0.0646,
      "default_speech_rate": "fast",
      "mean_rate_index": 2.463,
      "speech_rate_clamp": [
        "very_slow",
        "very_fast"
      ],
      "speech_rate_dist": {
        "very_slow": 12,
        "slow": 6,
        "normal": 14,
        "fast": 32,
        "very_fast": 18
      },
      "blush_prior": 0.345,
      "blush_default": 0,
      "compatible_emotions": [
        "惊讶·震惊",
        "焦急·紧张",
        "害羞·羞耻",
        "困惑·为难",
        "高兴·大笑"
      ],
      "conflict_emotions": [
        "发呆·无表情",
        "思考·认真",
        "温柔·微笑"
      ]
    },
    "发呆·无表情": {
      "count": 60,
      "ratio": 0.0343,
      "default_speech_rate": "slow",
      "mean_rate_index": 0.577,
      "speech_rate_clamp": [
        "very_slow",
        "slow"
      ],
      "speech_rate_dist": {
        "very_slow": 12,
        "slow": 13,
        "normal": 1,
        "fast": 0,
        "very_fast": 0
      },
      "blush_prior": 0.033,
      "blush_default": 0,
      "compatible_emotions": [
        "发呆·无表情",
        "思考·认真",
        "悲伤·沮丧",
        "困惑·为难"
      ],
      "conflict_emotions": [
        "高兴·大笑",
        "生气·不悦",
        "惊讶·震惊",
        "焦急·紧张"
      ]
    },
    "思考·认真": {
      "count": 108,
      "ratio": 0.0617,
      "default_speech_rate": "slow",
      "mean_rate_index": 1.402,
      "speech_rate_clamp": [
        "slow",
        "fast"
      ],
      "speech_rate_dist": {
        "very_slow": 3,
        "slow": 52,
        "normal": 26,
        "fast": 6,
        "very_fast": 0
      },
      "blush_prior": 0.046,
      "blush_default": 0,
      "compatible_emotions": [
        "思考·认真",
        "发呆·无表情",
        "困惑·为难",
        "温柔·微笑",
        "无奈·苦笑"
      ],
      "conflict_emotions": [
        "高兴·大笑",
        "惊讶·震惊"
      ]
    },
    "无奈·苦笑": {
      "count": 37,
      "ratio": 0.0212,
      "default_speech_rate": "normal",
      "mean_rate_index": 1.529,
      "speech_rate_clamp": [
        "slow",
        "normal"
      ],
      "speech_rate_dist": {
        "very_slow": 0,
        "slow": 16,
        "normal": 18,
        "fast": 0,
        "very_fast": 0
      },
      "blush_prior": 0.0,
      "blush_default": 0,
      "compatible_emotions": [
        "无奈·苦笑",
        "温柔·微笑",
        "悲伤·沮丧",
        "困惑·为难",
        "调侃·坏笑",
        "思考·认真"
      ],
      "conflict_emotions": [
        "惊讶·震惊",
        "高兴·大笑"
      ]
    },
    "调侃·坏笑": {
      "count": 170,
      "ratio": 0.0972,
      "default_speech_rate": "normal",
      "mean_rate_index": 1.682,
      "speech_rate_clamp": [
        "slow",
        "fast"
      ],
      "speech_rate_dist": {
        "very_slow": 2,
        "slow": 61,
        "normal": 71,
        "fast": 17,
        "very_fast": 0
      },
      "blush_prior": 0.265,
      "blush_default": 0,
      "compatible_emotions": [
        "调侃·坏笑",
        "高兴·大笑",
        "温柔·微笑",
        "亲密·恋慕",
        "生气·不悦"
      ],
      "conflict_emotions": [
        "悲伤·沮丧",
        "发呆·无表情",
        "焦急·紧张"
      ]
    },
    "亲密·恋慕": {
      "count": 297,
      "ratio": 0.1698,
      "default_speech_rate": "slow",
      "mean_rate_index": 0.913,
      "speech_rate_clamp": [
        "very_slow",
        "fast"
      ],
      "speech_rate_dist": {
        "very_slow": 68,
        "slow": 153,
        "normal": 17,
        "fast": 13,
        "very_fast": 1
      },
      "blush_prior": 0.801,
      "blush_default": 1,
      "compatible_emotions": [
        "亲密·恋慕",
        "温柔·微笑",
        "害羞·羞耻",
        "调侃·坏笑",
        "高兴·大笑"
      ],
      "conflict_emotions": [
        "生气·不悦",
        "发呆·无表情",
        "困惑·为难"
      ]
    }
  },
  "persona_id_baselines": {
    "dandere": {
      "count": 106,
      "mean_rate_index": 1.512,
      "rate_offset_from_global": -0.134,
      "default_rate_bias_tier": 0,
      "blush_rate": 0.491,
      "top_emotions": [
        "害羞·羞耻",
        "焦急·紧张",
        "温柔·微笑",
        "亲密·恋慕"
      ],
      "emotion_rate_overrides": {
        "温柔·微笑": {
          "n": 8,
          "default_speech_rate": "slow",
          "mean_rate_index": 1.25,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "害羞·羞耻": {
          "n": 20,
          "default_speech_rate": "fast",
          "mean_rate_index": 1.75,
          "speech_rate_clamp": [
            "very_slow",
            "fast"
          ]
        },
        "困惑·为难": {
          "n": 5,
          "default_speech_rate": "normal",
          "mean_rate_index": 2.0,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "焦急·紧张": {
          "n": 17,
          "default_speech_rate": "fast",
          "mean_rate_index": 1.529,
          "speech_rate_clamp": [
            "very_slow",
            "fast"
          ]
        },
        "悲伤·沮丧": {
          "n": 8,
          "default_speech_rate": "slow",
          "mean_rate_index": 1.0,
          "speech_rate_clamp": [
            "very_slow",
            "slow"
          ]
        },
        "惊讶·震惊": {
          "n": 9,
          "default_speech_rate": "very_fast",
          "mean_rate_index": 2.667,
          "speech_rate_clamp": [
            "very_slow",
            "very_fast"
          ]
        },
        "亲密·恋慕": {
          "n": 9,
          "default_speech_rate": "slow",
          "mean_rate_index": 0.556,
          "speech_rate_clamp": [
            "very_slow",
            "slow"
          ]
        }
      }
    },
    "default": {
      "count": 115,
      "mean_rate_index": 1.581,
      "rate_offset_from_global": -0.065,
      "default_rate_bias_tier": 0,
      "blush_rate": 0.313,
      "top_emotions": [
        "亲密·恋慕",
        "温柔·微笑",
        "生气·不悦",
        "思考·认真"
      ],
      "emotion_rate_overrides": {
        "温柔·微笑": {
          "n": 13,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.769,
          "speech_rate_clamp": [
            "slow",
            "fast"
          ]
        },
        "害羞·羞耻": {
          "n": 10,
          "default_speech_rate": "slow",
          "mean_rate_index": 2.3,
          "speech_rate_clamp": [
            "slow",
            "very_fast"
          ]
        },
        "生气·不悦": {
          "n": 8,
          "default_speech_rate": "slow",
          "mean_rate_index": 1.5,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "惊讶·震惊": {
          "n": 6,
          "default_speech_rate": "fast",
          "mean_rate_index": 2.5,
          "speech_rate_clamp": [
            "slow",
            "fast"
          ]
        },
        "思考·认真": {
          "n": 8,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.5,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "无奈·苦笑": {
          "n": 8,
          "default_speech_rate": "slow",
          "mean_rate_index": 1.375,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "调侃·坏笑": {
          "n": 7,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.571,
          "speech_rate_clamp": [
            "very_slow",
            "normal"
          ]
        },
        "亲密·恋慕": {
          "n": 18,
          "default_speech_rate": "slow",
          "mean_rate_index": 0.889,
          "speech_rate_clamp": [
            "very_slow",
            "normal"
          ]
        }
      }
    },
    "genki": {
      "count": 443,
      "mean_rate_index": 2.019,
      "rate_offset_from_global": 0.373,
      "default_rate_bias_tier": 1,
      "blush_rate": 0.391,
      "top_emotions": [
        "亲密·恋慕",
        "高兴·大笑",
        "害羞·羞耻",
        "焦急·紧张"
      ],
      "emotion_rate_overrides": {
        "高兴·大笑": {
          "n": 54,
          "default_speech_rate": "fast",
          "mean_rate_index": 2.907,
          "speech_rate_clamp": [
            "normal",
            "very_fast"
          ]
        },
        "温柔·微笑": {
          "n": 25,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.68,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "害羞·羞耻": {
          "n": 60,
          "default_speech_rate": "fast",
          "mean_rate_index": 1.883,
          "speech_rate_clamp": [
            "very_slow",
            "very_fast"
          ]
        },
        "困惑·为难": {
          "n": 11,
          "default_speech_rate": "slow",
          "mean_rate_index": 1.455,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "焦急·紧张": {
          "n": 40,
          "default_speech_rate": "fast",
          "mean_rate_index": 3.0,
          "speech_rate_clamp": [
            "slow",
            "very_fast"
          ]
        },
        "生气·不悦": {
          "n": 11,
          "default_speech_rate": "fast",
          "mean_rate_index": 2.727,
          "speech_rate_clamp": [
            "slow",
            "very_fast"
          ]
        },
        "悲伤·沮丧": {
          "n": 24,
          "default_speech_rate": "slow",
          "mean_rate_index": 0.792,
          "speech_rate_clamp": [
            "very_slow",
            "slow"
          ]
        },
        "惊讶·震惊": {
          "n": 25,
          "default_speech_rate": "fast",
          "mean_rate_index": 2.56,
          "speech_rate_clamp": [
            "very_slow",
            "very_fast"
          ]
        },
        "思考·认真": {
          "n": 9,
          "default_speech_rate": "fast",
          "mean_rate_index": 2.444,
          "speech_rate_clamp": [
            "slow",
            "fast"
          ]
        },
        "无奈·苦笑": {
          "n": 7,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.714,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "调侃·坏笑": {
          "n": 26,
          "default_speech_rate": "normal",
          "mean_rate_index": 2.154,
          "speech_rate_clamp": [
            "slow",
            "fast"
          ]
        },
        "亲密·恋慕": {
          "n": 74,
          "default_speech_rate": "slow",
          "mean_rate_index": 1.257,
          "speech_rate_clamp": [
            "very_slow",
            "fast"
          ]
        }
      }
    },
    "kuudere": {
      "count": 333,
      "mean_rate_index": 1.258,
      "rate_offset_from_global": -0.387,
      "default_rate_bias_tier": -1,
      "blush_rate": 0.42,
      "top_emotions": [
        "害羞·羞耻",
        "思考·认真",
        "亲密·恋慕",
        "温柔·微笑"
      ],
      "emotion_rate_overrides": {
        "温柔·微笑": {
          "n": 39,
          "default_speech_rate": "slow",
          "mean_rate_index": 1.103,
          "speech_rate_clamp": [
            "very_slow",
            "normal"
          ]
        },
        "害羞·羞耻": {
          "n": 56,
          "default_speech_rate": "slow",
          "mean_rate_index": 1.393,
          "speech_rate_clamp": [
            "very_slow",
            "fast"
          ]
        },
        "困惑·为难": {
          "n": 10,
          "default_speech_rate": "slow",
          "mean_rate_index": 0.8,
          "speech_rate_clamp": [
            "very_slow",
            "slow"
          ]
        },
        "焦急·紧张": {
          "n": 20,
          "default_speech_rate": "fast",
          "mean_rate_index": 2.0,
          "speech_rate_clamp": [
            "very_slow",
            "fast"
          ]
        },
        "生气·不悦": {
          "n": 30,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.867,
          "speech_rate_clamp": [
            "slow",
            "fast"
          ]
        },
        "悲伤·沮丧": {
          "n": 11,
          "default_speech_rate": "very_slow",
          "mean_rate_index": 0.636,
          "speech_rate_clamp": [
            "very_slow",
            "slow"
          ]
        },
        "惊讶·震惊": {
          "n": 18,
          "default_speech_rate": "fast",
          "mean_rate_index": 1.833,
          "speech_rate_clamp": [
            "very_slow",
            "fast"
          ]
        },
        "发呆·无表情": {
          "n": 18,
          "default_speech_rate": "slow",
          "mean_rate_index": 0.722,
          "speech_rate_clamp": [
            "very_slow",
            "slow"
          ]
        },
        "思考·认真": {
          "n": 45,
          "default_speech_rate": "slow",
          "mean_rate_index": 1.133,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "调侃·坏笑": {
          "n": 5,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.8,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "亲密·恋慕": {
          "n": 39,
          "default_speech_rate": "slow",
          "mean_rate_index": 0.615,
          "speech_rate_clamp": [
            "very_slow",
            "slow"
          ]
        }
      }
    },
    "mesugaki": {
      "count": 107,
      "mean_rate_index": 1.4,
      "rate_offset_from_global": -0.246,
      "default_rate_bias_tier": 0,
      "blush_rate": 0.439,
      "top_emotions": [
        "调侃·坏笑",
        "亲密·恋慕",
        "温柔·微笑",
        "害羞·羞耻"
      ],
      "emotion_rate_overrides": {
        "温柔·微笑": {
          "n": 6,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.667,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "害羞·羞耻": {
          "n": 6,
          "default_speech_rate": "very_slow",
          "mean_rate_index": 1.0,
          "speech_rate_clamp": [
            "very_slow",
            "fast"
          ]
        },
        "调侃·坏笑": {
          "n": 38,
          "default_speech_rate": "slow",
          "mean_rate_index": 1.5,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "亲密·恋慕": {
          "n": 22,
          "default_speech_rate": "slow",
          "mean_rate_index": 0.909,
          "speech_rate_clamp": [
            "very_slow",
            "normal"
          ]
        }
      }
    },
    "ojousama_polite": {
      "count": 214,
      "mean_rate_index": 1.794,
      "rate_offset_from_global": 0.149,
      "default_rate_bias_tier": 0,
      "blush_rate": 0.388,
      "top_emotions": [
        "害羞·羞耻",
        "调侃·坏笑",
        "亲密·恋慕",
        "温柔·微笑"
      ],
      "emotion_rate_overrides": {
        "温柔·微笑": {
          "n": 21,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.762,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "害羞·羞耻": {
          "n": 33,
          "default_speech_rate": "fast",
          "mean_rate_index": 2.485,
          "speech_rate_clamp": [
            "very_slow",
            "very_fast"
          ]
        },
        "焦急·紧张": {
          "n": 13,
          "default_speech_rate": "fast",
          "mean_rate_index": 2.692,
          "speech_rate_clamp": [
            "slow",
            "fast"
          ]
        },
        "生气·不悦": {
          "n": 19,
          "default_speech_rate": "normal",
          "mean_rate_index": 2.053,
          "speech_rate_clamp": [
            "slow",
            "fast"
          ]
        },
        "悲伤·沮丧": {
          "n": 8,
          "default_speech_rate": "slow",
          "mean_rate_index": 0.625,
          "speech_rate_clamp": [
            "very_slow",
            "slow"
          ]
        },
        "惊讶·震惊": {
          "n": 6,
          "default_speech_rate": "very_fast",
          "mean_rate_index": 3.667,
          "speech_rate_clamp": [
            "fast",
            "very_fast"
          ]
        },
        "思考·认真": {
          "n": 13,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.462,
          "speech_rate_clamp": [
            "very_slow",
            "normal"
          ]
        },
        "无奈·苦笑": {
          "n": 5,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.8,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "调侃·坏笑": {
          "n": 33,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.576,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "亲密·恋慕": {
          "n": 28,
          "default_speech_rate": "slow",
          "mean_rate_index": 0.75,
          "speech_rate_clamp": [
            "very_slow",
            "slow"
          ]
        }
      }
    },
    "oneesan": {
      "count": 102,
      "mean_rate_index": 1.179,
      "rate_offset_from_global": -0.467,
      "default_rate_bias_tier": -1,
      "blush_rate": 0.314,
      "top_emotions": [
        "温柔·微笑",
        "亲密·恋慕",
        "调侃·坏笑",
        "高兴·大笑"
      ],
      "emotion_rate_overrides": {
        "高兴·大笑": {
          "n": 6,
          "default_speech_rate": "normal",
          "mean_rate_index": 2.167,
          "speech_rate_clamp": [
            "normal",
            "normal"
          ]
        },
        "温柔·微笑": {
          "n": 32,
          "default_speech_rate": "slow",
          "mean_rate_index": 1.344,
          "speech_rate_clamp": [
            "very_slow",
            "normal"
          ]
        },
        "调侃·坏笑": {
          "n": 10,
          "default_speech_rate": "slow",
          "mean_rate_index": 1.3,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "亲密·恋慕": {
          "n": 21,
          "default_speech_rate": "slow",
          "mean_rate_index": 0.619,
          "speech_rate_clamp": [
            "very_slow",
            "slow"
          ]
        }
      }
    },
    "tsundere": {
      "count": 221,
      "mean_rate_index": 1.936,
      "rate_offset_from_global": 0.291,
      "default_rate_bias_tier": 0,
      "blush_rate": 0.385,
      "top_emotions": [
        "害羞·羞耻",
        "生气·不悦",
        "调侃·坏笑",
        "亲密·恋慕"
      ],
      "emotion_rate_overrides": {
        "温柔·微笑": {
          "n": 7,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.571,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "害羞·羞耻": {
          "n": 47,
          "default_speech_rate": "fast",
          "mean_rate_index": 1.979,
          "speech_rate_clamp": [
            "very_slow",
            "fast"
          ]
        },
        "焦急·紧张": {
          "n": 6,
          "default_speech_rate": "very_slow",
          "mean_rate_index": 1.667,
          "speech_rate_clamp": [
            "very_slow",
            "fast"
          ]
        },
        "生气·不悦": {
          "n": 42,
          "default_speech_rate": "normal",
          "mean_rate_index": 2.381,
          "speech_rate_clamp": [
            "slow",
            "fast"
          ]
        },
        "悲伤·沮丧": {
          "n": 6,
          "default_speech_rate": "slow",
          "mean_rate_index": 0.5,
          "speech_rate_clamp": [
            "very_slow",
            "slow"
          ]
        },
        "惊讶·震惊": {
          "n": 9,
          "default_speech_rate": "very_fast",
          "mean_rate_index": 2.556,
          "speech_rate_clamp": [
            "very_slow",
            "very_fast"
          ]
        },
        "思考·认真": {
          "n": 7,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.571,
          "speech_rate_clamp": [
            "very_slow",
            "normal"
          ]
        },
        "无奈·苦笑": {
          "n": 8,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.625,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "调侃·坏笑": {
          "n": 21,
          "default_speech_rate": "normal",
          "mean_rate_index": 1.857,
          "speech_rate_clamp": [
            "slow",
            "fast"
          ]
        },
        "亲密·恋慕": {
          "n": 13,
          "default_speech_rate": "very_slow",
          "mean_rate_index": 1.231,
          "speech_rate_clamp": [
            "very_slow",
            "fast"
          ]
        }
      }
    },
    "yandere": {
      "count": 108,
      "mean_rate_index": 1.395,
      "rate_offset_from_global": -0.251,
      "default_rate_bias_tier": 0,
      "blush_rate": 0.306,
      "top_emotions": [
        "亲密·恋慕",
        "温柔·微笑",
        "调侃·坏笑",
        "发呆·无表情"
      ],
      "emotion_rate_overrides": {
        "高兴·大笑": {
          "n": 6,
          "default_speech_rate": "fast",
          "mean_rate_index": 2.5,
          "speech_rate_clamp": [
            "slow",
            "fast"
          ]
        },
        "温柔·微笑": {
          "n": 16,
          "default_speech_rate": "slow",
          "mean_rate_index": 1.312,
          "speech_rate_clamp": [
            "very_slow",
            "normal"
          ]
        },
        "生气·不悦": {
          "n": 7,
          "default_speech_rate": "fast",
          "mean_rate_index": 2.429,
          "speech_rate_clamp": [
            "slow",
            "fast"
          ]
        },
        "悲伤·沮丧": {
          "n": 5,
          "default_speech_rate": "very_slow",
          "mean_rate_index": 0.8,
          "speech_rate_clamp": [
            "very_slow",
            "slow"
          ]
        },
        "调侃·坏笑": {
          "n": 11,
          "default_speech_rate": "slow",
          "mean_rate_index": 1.545,
          "speech_rate_clamp": [
            "slow",
            "normal"
          ]
        },
        "亲密·恋慕": {
          "n": 28,
          "default_speech_rate": "slow",
          "mean_rate_index": 0.786,
          "speech_rate_clamp": [
            "very_slow",
            "slow"
          ]
        }
      }
    }
  },
  "persona_folder_baselines": {
    "01_傲娇大小姐": {
      "persona_id": "ojousama_polite",
      "count": 116,
      "mean_rate_index": 2.021,
      "rate_offset_from_global": 0.375,
      "blush_rate": 0.526
    },
    "02_暴躁不良少女": {
      "persona_id": "tsundere",
      "count": 107,
      "mean_rate_index": 2.333,
      "rate_offset_from_global": 0.688,
      "blush_rate": 0.458
    },
    "03_元气笨蛋": {
      "persona_id": "genki",
      "count": 114,
      "mean_rate_index": 2.198,
      "rate_offset_from_global": 0.552,
      "blush_rate": 0.333
    },
    "04_小恶魔学妹": {
      "persona_id": "mesugaki",
      "count": 107,
      "mean_rate_index": 1.4,
      "rate_offset_from_global": -0.246,
      "blush_rate": 0.439
    },
    "05_三无少女": {
      "persona_id": "kuudere",
      "count": 123,
      "mean_rate_index": 0.724,
      "rate_offset_from_global": -0.922,
      "blush_rate": 0.398
    },
    "06_冷面毒舌天才": {
      "persona_id": "kuudere",
      "count": 105,
      "mean_rate_index": 1.723,
      "rate_offset_from_global": 0.077,
      "blush_rate": 0.476
    },
    "07_温柔大姐姐": {
      "persona_id": "oneesan",
      "count": 102,
      "mean_rate_index": 1.179,
      "rate_offset_from_global": -0.467,
      "blush_rate": 0.314
    },
    "08_微笑腹黑优等生": {
      "persona_id": "ojousama_polite",
      "count": 98,
      "mean_rate_index": 1.536,
      "rate_offset_from_global": -0.11,
      "blush_rate": 0.224
    },
    "09_社恐文学少女": {
      "persona_id": "dandere",
      "count": 106,
      "mean_rate_index": 1.512,
      "rate_offset_from_global": -0.134,
      "blush_rate": 0.491
    },
    "10_重度依存病娇": {
      "persona_id": "yandere",
      "count": 108,
      "mean_rate_index": 1.395,
      "rate_offset_from_global": -0.251,
      "blush_rate": 0.306
    },
    "11_妄想中二病少女": {
      "persona_id": "genki",
      "count": 105,
      "mean_rate_index": 2.038,
      "rate_offset_from_global": 0.393,
      "blush_rate": 0.495
    },
    "12_傲慢魔王反派": {
      "persona_id": "tsundere",
      "count": 114,
      "mean_rate_index": 1.562,
      "rate_offset_from_global": -0.084,
      "blush_rate": 0.316
    },
    "13_营业偶像Vtuber": {
      "persona_id": "genki",
      "count": 117,
      "mean_rate_index": 1.819,
      "rate_offset_from_global": 0.173,
      "blush_rate": 0.419
    },
    "14_疲惫职场社畜前辈": {
      "persona_id": "default",
      "count": 115,
      "mean_rate_index": 1.581,
      "rate_offset_from_global": -0.065,
      "blush_rate": 0.313
    },
    "15_兽耳娘忠犬系": {
      "persona_id": "genki",
      "count": 107,
      "mean_rate_index": 2.01,
      "rate_offset_from_global": 0.365,
      "blush_rate": 0.318
    },
    "16_古风巫女": {
      "persona_id": "kuudere",
      "count": 105,
      "mean_rate_index": 1.495,
      "rate_offset_from_global": -0.151,
      "blush_rate": 0.39
    }
  },
  "blush_rules": {
    "strong_positive_emotions": [
      "害羞·羞耻",
      "亲密·恋慕"
    ],
    "strong_negative_emotions": [
      "无奈·苦笑",
      "发呆·无表情",
      "思考·认真"
    ],
    "cue_groups": {
      "explicit_redness": {
        "pattern": "泛红|通红|微红|薄红|绯红|红晕|红霞|涨红|爆红|羞红|红透|染红|烧红|发红",
        "matched": 129,
        "blush_1_precision": 0.798
      },
      "explicit_heat": {
        "pattern": "发烫|滚烫|灼热|燥热|热气腾腾|烧了起来|烧得|烫得|热意涌上",
        "matched": 198,
        "blush_1_precision": 0.803
      },
      "explicit_shy_body": {
        "pattern": "耳根|耳尖|耳垂|脸颊|面颊|双颊|脖颈泛|埋进.*怀|捂住脸|别过脸|视线.*弹开|不敢看",
        "matched": 195,
        "blush_1_precision": 0.754
      },
      "explicit_shy_word": {
        "pattern": "羞耻|羞恼|娇羞|害羞|笨蛋|讨厌|不准看|别看|亲密|接吻|吻上|贴上.*唇",
        "matched": 71,
        "blush_1_precision": 0.62
      }
    },
    "physiological_exclusions_regex": "高烧|发烧|退烧|感冒|微醺|酒精|醉意|喝高球|喝醉|辣出眼泪|被辣|冻得",
    "sandwich_debounce": {
      "enabled": true,
      "empirical_1_x_1_rate": 0.955,
      "empirical_0_x_0_rate": 0.945,
      "protect_emotions": [
        "害羞·羞耻"
      ]
    }
  },
  "sequence_smoothing": {
    "turn_boundary_regex": "突然|骤然|猛地|话音未落|然而|但是|却|紧接着|瞬间|霎时间|下一秒|咔哒|哐当|轰隆",
    "turn_continuity_decay": 0.2,
    "recommended_emotion_viterbi_lambda": 0.35,
    "recommended_rate_viterbi_lambda": 0.12,
    "emotion_transition_log_probs": {
      "高兴·大笑": {
        "高兴·大笑": -0.9938,
        "温柔·微笑": -1.8312,
        "害羞·羞耻": -3.5891,
        "困惑·为难": -5.1985,
        "焦急·紧张": -3.2526,
        "生气·不悦": -3.5891,
        "悲伤·沮丧": -5.1985,
        "惊讶·震惊": -3.2526,
        "发呆·无表情": -5.1985,
        "思考·认真": -3.0013,
        "无奈·苦笑": -3.0013,
        "调侃·坏笑": -2.154,
        "亲密·恋慕": -2.2541
      },
      "温柔·微笑": {
        "高兴·大笑": -2.6189,
        "温柔·微笑": -0.9935,
        "害羞·羞耻": -2.8933,
        "困惑·为难": -4.7391,
        "焦急·紧张": -3.4398,
        "生气·不悦": -3.2728,
        "悲伤·沮丧": -3.2728,
        "惊讶·震惊": -3.1297,
        "发呆·无表情": -5.8377,
        "思考·认真": -2.8933,
        "无奈·苦笑": -3.2728,
        "调侃·坏笑": -2.2268,
        "亲密·恋慕": -1.9876
      },
      "害羞·羞耻": {
        "高兴·大笑": -4.1744,
        "温柔·微笑": -2.9014,
        "害羞·羞耻": -0.5948,
        "困惑·为难": -5.0217,
        "焦急·紧张": -3.1759,
        "生气·不悦": -3.7224,
        "悲伤·沮丧": -5.0217,
        "惊讶·震惊": -2.9848,
        "发呆·无表情": -6.1203,
        "思考·认真": -5.0217,
        "无奈·苦笑": -6.1203,
        "调侃·坏笑": -3.7224,
        "亲密·恋慕": -1.5456
      },
      "困惑·为难": {
        "高兴·大笑": -3.434,
        "温柔·微笑": -3.434,
        "害羞·羞耻": -2.9232,
        "困惑·为难": -1.9677,
        "焦急·紧张": -2.9232,
        "生气·不悦": -1.9677,
        "悲伤·沮丧": -2.9232,
        "惊讶·震惊": -1.4881,
        "发呆·无表情": -3.434,
        "思考·认真": -1.8245,
        "无奈·苦笑": -4.5326,
        "调侃·坏笑": -2.9232,
        "亲密·恋慕": -4.5326
      },
      "焦急·紧张": {
        "高兴·大笑": -3.4049,
        "温柔·微笑": -2.6577,
        "害羞·羞耻": -1.6703,
        "困惑·为难": -3.0372,
        "焦急·紧张": -1.2846,
        "生气·不悦": -2.8941,
        "悲伤·沮丧": -2.3063,
        "惊讶·震惊": -2.5576,
        "发呆·无表情": -5.6021,
        "思考·认真": -3.4049,
        "无奈·苦笑": -3.4049,
        "调侃·坏笑": -3.4049,
        "亲密·恋慕": -3.0372
      },
      "生气·不悦": {
        "高兴·大笑": -5.5947,
        "温柔·微笑": -3.3975,
        "害羞·羞耻": -3.6488,
        "困惑·为难": -3.6488,
        "焦急·紧张": -3.1968,
        "生气·不悦": -0.9034,
        "悲伤·沮丧": -3.6488,
        "惊讶·震惊": -2.6503,
        "发呆·无表情": -3.3975,
        "思考·认真": -2.1607,
        "无奈·苦笑": -2.8867,
        "调侃·坏笑": -2.5502,
        "亲密·恋慕": -2.4592
      },
      "悲伤·沮丧": {
        "高兴·大笑": -3.5891,
        "温柔·微笑": -2.2541,
        "害羞·羞耻": -3.2526,
        "困惑·为难": -3.5891,
        "焦急·紧张": -2.4904,
        "生气·不悦": -3.5891,
        "悲伤·沮丧": -0.9358,
        "惊讶·震惊": -2.4904,
        "发呆·无表情": -5.1985,
        "思考·认真": -4.0999,
        "无奈·苦笑": -2.8006,
        "调侃·坏笑": -5.1985,
        "亲密·恋慕": -2.063
      },
      "惊讶·震惊": {
        "高兴·大笑": -2.3326,
        "温柔·微笑": -2.6348,
        "害羞·羞耻": -1.0492,
        "困惑·为难": -4.3694,
        "焦急·紧张": -1.7545,
        "生气·不悦": -2.9031,
        "悲伤·沮丧": -3.8586,
        "惊讶·震惊": -2.76,
        "发呆·无表情": -3.8586,
        "思考·认真": -3.5221,
        "无奈·苦笑": -5.4681,
        "调侃·坏笑": -3.5221,
        "亲密·恋慕": -2.6348
      },
      "发呆·无表情": {
        "高兴·大笑": -4.8752,
        "温柔·微笑": -1.9308,
        "害羞·羞耻": -3.7766,
        "困惑·为难": -2.9293,
        "焦急·紧张": -3.2658,
        "生气·不悦": -2.678,
        "悲伤·沮丧": -3.2658,
        "惊讶·震惊": -2.3102,
        "发呆·无表情": -2.1671,
        "思考·认真": -1.6563,
        "无奈·苦笑": -3.2658,
        "调侃·坏笑": -2.4773,
        "亲密·恋慕": -2.3102
      },
      "思考·认真": {
        "高兴·大笑": -2.7963,
        "温柔·微笑": -1.9273,
        "害羞·羞耻": -2.9634,
        "困惑·为难": -2.9634,
        "焦急·紧张": -2.4169,
        "生气·不悦": -2.3168,
        "悲伤·沮丧": -3.1641,
        "惊讶·震惊": -2.4169,
        "发呆·无表情": -2.9634,
        "思考·认真": -1.5546,
        "无奈·苦笑": -3.7519,
        "调侃·坏笑": -2.9634,
        "亲密·恋慕": -3.4154
      },
      "无奈·苦笑": {
        "高兴·大笑": -2.785,
        "温柔·微笑": -2.785,
        "害羞·羞耻": -2.785,
        "困惑·为难": -2.785,
        "焦急·紧张": -3.2958,
        "生气·不悦": -2.4485,
        "悲伤·沮丧": -2.785,
        "惊讶·震惊": -3.2958,
        "发呆·无表情": -2.785,
        "思考·认真": -1.5612,
        "无奈·苦笑": -1.9966,
        "调侃·坏笑": -2.785,
        "亲密·恋慕": -2.785
      },
      "调侃·坏笑": {
        "高兴·大笑": -4.1558,
        "温柔·微笑": -2.7207,
        "害羞·羞耻": -3.2002,
        "困惑·为难": -5.7652,
        "焦急·紧张": -3.3673,
        "生气·不悦": -2.8208,
        "悲伤·沮丧": -4.1558,
        "惊讶·震惊": -2.2098,
        "发呆·无表情": -5.7652,
        "思考·认真": -3.8193,
        "无奈·苦笑": -4.6666,
        "调侃·坏笑": -0.7218,
        "亲密·恋慕": -2.004
      },
      "亲密·恋慕": {
        "高兴·大笑": -3.9008,
        "温柔·微笑": -2.3369,
        "害羞·羞耻": -2.2914,
        "困惑·为难": -4.9995,
        "焦急·紧张": -4.4886,
        "生气·不悦": -4.9995,
        "悲伤·沮丧": -4.9995,
        "惊讶·震惊": -3.2649,
        "发呆·无表情": -6.0981,
        "思考·认真": -4.4886,
        "无奈·苦笑": -6.0981,
        "调侃·坏笑": -2.8022,
        "亲密·恋慕": -0.4526
      }
    },
    "rate_transition_log_probs": {
      "very_slow": {
        "very_slow": -1.1708,
        "slow": -0.6931,
        "normal": -2.6647,
        "fast": -2.1722,
        "very_fast": -5.0626
      },
      "slow": {
        "very_slow": -1.7302,
        "slow": -0.6779,
        "normal": -1.6939,
        "fast": -2.2535,
        "very_fast": -3.6398
      },
      "normal": {
        "very_slow": -2.9857,
        "slow": -1.2394,
        "normal": -0.8339,
        "fast": -1.7234,
        "very_fast": -3.0547
      },
      "fast": {
        "very_slow": -2.2156,
        "slow": -1.5563,
        "normal": -1.6849,
        "fast": -0.9072,
        "very_fast": -2.3979
      },
      "very_fast": {
        "very_slow": -2.6101,
        "slow": -1.9169,
        "normal": -2.0223,
        "fast": -0.8183,
        "very_fast": -1.5805
      }
    }
  },
  "speech_rate_model": {
    "type": "multinomial_linear_feature_table",
    "action_tempo_regexes": {
      "slow": "低声|轻声|小声|喃喃|呢喃|沙哑|哽咽|打着颤|发颤|气音|耳畔|耳边|贴着.*耳|缓缓|慢条斯理|迟缓|停顿|一字一顿|压低|破碎|喘息|轻叹|叹了口气|无力|虚弱|含糊|微弱|蚊呐|慢悠悠|懒洋洋|柔声|轻柔|平静|沉稳|垂眸|低语|耳语|气若游丝",
      "very_slow": "哽咽|沙哑|破碎|气音|蚊呐|颤抖|打着颤|气若游丝|泪水|泪珠|抽泣|失神|呆呆|耳语|贴着.*耳|哑着|嘶哑|气息不稳|喘息",
      "fast": "急促|脱口|连珠炮|抢话|打断|猛地|骤然|炸毛|跳起来|尖叫|大喊|咆哮|怒斥|吼|飞扑|手忙脚乱|慌忙|匆忙|语无伦次|慌乱|急切|大声|欢呼|兴冲冲|雀跃|迫不及待|连声|急忙|迅速|咬牙切齿|激动|兴奋|眉飞色舞",
      "very_fast": "尖叫|咆哮|怒吼|大喊|吼|连珠炮|语无伦次|飞扑|炸毛|手忙脚乱|惊叫|失声|嘶吼",
      "stutter": "([\\u4e00-\\u9fff])、\\1|唔、唔|谁、谁|不、不|你、你|我、我|才、才|没、没|谢、谢|这、这|那、那"
    },
    "weights_by_tier": {
      "very_slow": {
        "act_fast": -0.2247,
        "act_fast_cnt": -0.0922,
        "act_slow": 0.1181,
        "act_slow_cnt": 0.2528,
        "act_vslow": 0.3932,
        "bias": -0.53,
        "blush:0": -0.719,
        "blush:1": -0.1988,
        "double_exc": -0.0537,
        "dsh_exc": -0.0882,
        "ell_cnt": 0.4017,
        "ell_density": 1.468,
        "ell_end": 0.2408,
        "ell_ge2": 0.4397,
        "ell_start": 0.1072,
        "emo:亲密·恋慕": 0.6127,
        "emo:发呆·无表情": 1.1462,
        "emo:困惑·为难": -0.7475,
        "emo:害羞·羞耻": -0.3044,
        "emo:思考·认真": 0.1701,
        "emo:悲伤·沮丧": 1.4593,
        "emo:惊讶·震惊": -1.5582,
        "emo:无奈·苦笑": -1.1577,
        "emo:温柔·微笑": -0.2243,
        "emo:焦急·紧张": -0.9223,
        "emo:生气·不悦": -1.4404,
        "emo:调侃·坏笑": -0.5686,
        "emo:高兴·大笑": -1.5145,
        "exc_cnt": -0.3361,
        "exc_ge1": -0.8901,
        "exc_ge2": -0.3578,
        "long_spoken": -0.2963,
        "next_emo:亲密·恋慕": -0.3185,
        "next_emo:发呆·无表情": 0.033,
        "next_emo:困惑·为难": -0.7893,
        "next_emo:害羞·羞耻": -0.8882,
        "next_emo:思考·认真": 0.8529,
        "next_emo:悲伤·沮丧": -0.6641,
        "next_emo:惊讶·震惊": -0.8553,
        "next_emo:无奈·苦笑": -0.3053,
        "next_emo:温柔·微笑": -1.1545,
        "next_emo:焦急·紧张": -0.1576,
        "next_emo:生气·不悦": 0.4331,
        "next_emo:调侃·坏笑": -0.6297,
        "next_emo:高兴·大笑": -0.5613,
        "pf:01_傲娇大小姐": -0.2381,
        "pf:02_暴躁不良少女": -0.6805,
        "pf:03_元气笨蛋": 0.7256,
        "pf:04_小恶魔学妹": 0.0107,
        "pf:05_三无少女": 0.9757,
        "pf:06_冷面毒舌天才": -1.1615,
        "pf:07_温柔大姐姐": 0.2227,
        "pf:08_微笑腹黑优等生": -0.5701,
        "pf:09_社恐文学少女": -0.4703,
        "pf:10_重度依存病娇": -0.4132,
        "pf:11_妄想中二病少女": -0.45,
        "pf:12_傲慢魔王反派": 0.5222,
        "pf:13_营业偶像Vtuber": -0.1841,
        "pf:14_疲惫职场社畜前辈": -1.0142,
        "pf:15_兽耳娘忠犬系": -2.0579,
        "pf:16_古风巫女": -0.6017,
        "pid:dandere": -0.4703,
        "pid:default": -1.0142,
        "pid:genki": -0.8596,
        "pid:kuudere": -0.2953,
        "pid:mesugaki": 0.0107,
        "pid:ojousama_polite": -0.5344,
        "pid:oneesan": 0.2227,
        "pid:tsundere": -0.154,
        "pid:yandere": -0.4132,
        "prev_emo:亲密·恋慕": 0.6108,
        "prev_emo:发呆·无表情": 0.3989,
        "prev_emo:困惑·为难": -0.8079,
        "prev_emo:害羞·羞耻": 0.3463,
        "prev_emo:思考·认真": -0.1057,
        "prev_emo:悲伤·沮丧": 0.6946,
        "prev_emo:惊讶·震惊": -0.1602,
        "prev_emo:无奈·苦笑": -0.2909,
        "prev_emo:温柔·微笑": -1.495,
        "prev_emo:焦急·紧张": -0.1303,
        "prev_emo:生气·不悦": -0.1366,
        "prev_emo:调侃·坏笑": -0.7385,
        "prev_emo:高兴·大笑": 0.0721,
        "qst_ge1": -0.0937,
        "short_ell": 0.3943,
        "short_exc": 0.0164,
        "stutter": 0.2044,
        "tilde_heart": -0.1089,
        "tt:dialogue": -0.3962,
        "tt:human_sfx": 1.9255,
        "tt:thought": -1.413
      },
      "slow": {
        "act_fast": -0.3478,
        "act_fast_cnt": -0.195,
        "act_slow": 0.3319,
        "act_slow_cnt": 0.1108,
        "act_vfast": 0.1894,
        "act_vslow": 0.117,
        "bias": 0.2858,
        "blush:0": 0.1702,
        "blush:1": 0.4092,
        "double_exc": -0.1344,
        "dsh_exc": -0.1719,
        "ell_cnt": 0.1253,
        "ell_density": 0.4656,
        "ell_end": 0.0684,
        "ell_ge2": 0.0169,
        "ell_start": 0.283,
        "emo:亲密·恋慕": 1.0168,
        "emo:发呆·无表情": 0.6604,
        "emo:困惑·为难": 0.3537,
        "emo:害羞·羞耻": -0.2448,
        "emo:思考·认真": 1.2877,
        "emo:悲伤·沮丧": 0.3502,
        "emo:惊讶·震惊": -1.5896,
        "emo:无奈·苦笑": 1.1718,
        "emo:温柔·微笑": 0.9769,
        "emo:焦急·紧张": -1.0227,
        "emo:生气·不悦": -0.0566,
        "emo:调侃·坏笑": 0.4672,
        "emo:高兴·大笑": -1.1988,
        "exc_cnt": -0.4217,
        "exc_ge1": -1.1786,
        "exc_ge2": -0.3552,
        "long_spoken": -0.1716,
        "next_emo:亲密·恋慕": 0.501,
        "next_emo:发呆·无表情": 0.0933,
        "next_emo:困惑·为难": -0.8514,
        "next_emo:害羞·羞耻": 0.5217,
        "next_emo:思考·认真": 0.1617,
        "next_emo:悲伤·沮丧": 1.0568,
        "next_emo:惊讶·震惊": -0.0886,
        "next_emo:无奈·苦笑": -0.3435,
        "next_emo:温柔·微笑": -0.1531,
        "next_emo:焦急·紧张": -0.6761,
        "next_emo:生气·不悦": 0.5739,
        "next_emo:调侃·坏笑": 0.9501,
        "next_emo:高兴·大笑": -0.0407,
        "pf:01_傲娇大小姐": -0.1685,
        "pf:02_暴躁不良少女": -0.5735,
        "pf:03_元气笨蛋": -0.3236,
        "pf:04_小恶魔学妹": -0.0864,
        "pf:05_三无少女": 1.4194,
        "pf:06_冷面毒舌天才": -0.3602,
        "pf:07_温柔大姐姐": 0.5846,
        "pf:08_微笑腹黑优等生": 0.2474,
        "pf:09_社恐文学少女": 0.3128,
        "pf:10_重度依存病娇": 0.1771,
        "pf:11_妄想中二病少女": 0.5548,
        "pf:12_傲慢魔王反派": 0.5697,
        "pf:13_营业偶像Vtuber": 0.0852,
        "pf:14_疲惫职场社畜前辈": 0.3748,
        "pf:15_兽耳娘忠犬系": -0.1121,
        "pf:16_古风巫女": -0.2192,
        "pid:dandere": 0.3128,
        "pid:default": 0.3748,
        "pid:genki": 0.1433,
        "pid:kuudere": 0.4486,
        "pid:mesugaki": -0.0864,
        "pid:ojousama_polite": 0.0414,
        "pid:oneesan": 0.5846,
        "pid:tsundere": 0.0685,
        "pid:yandere": 0.1771,
        "prev_emo:亲密·恋慕": 0.1603,
        "prev_emo:发呆·无表情": 0.5344,
        "prev_emo:困惑·为难": 0.3157,
        "prev_emo:害羞·羞耻": -0.4109,
        "prev_emo:思考·认真": 0.0925,
        "prev_emo:悲伤·沮丧": -0.8052,
        "prev_emo:惊讶·震惊": -0.4124,
        "prev_emo:无奈·苦笑": -0.1112,
        "prev_emo:温柔·微笑": 0.8201,
        "prev_emo:焦急·紧张": -0.3058,
        "prev_emo:生气·不悦": -0.2107,
        "prev_emo:调侃·坏笑": 0.8661,
        "prev_emo:高兴·大笑": -0.3659,
        "qst_ge1": -0.1043,
        "short_ell": -0.3063,
        "short_exc": -0.2525,
        "stutter": -0.5418,
        "tilde_heart": 0.0504,
        "tt:dialogue": 0.0607,
        "tt:human_sfx": 0.1657,
        "tt:thought": 0.6905
      },
      "normal": {
        "act_fast": -0.2032,
        "act_fast_cnt": 0.0087,
        "act_slow": -0.0375,
        "act_slow_cnt": -0.2088,
        "act_vfast": -0.2438,
        "act_vslow": -0.4275,
        "bias": 0.4445,
        "blush:0": 0.4089,
        "blush:1": 0.4662,
        "double_exc": -0.1818,
        "dsh_exc": -0.3485,
        "ell_cnt": -0.0529,
        "ell_density": -0.5461,
        "ell_end": -0.0917,
        "ell_ge2": -0.0177,
        "ell_start": -0.0428,
        "emo:亲密·恋慕": -0.5202,
        "emo:发呆·无表情": -0.72,
        "emo:困惑·为难": 1.5199,
        "emo:害羞·羞耻": -0.356,
        "emo:思考·认真": 0.725,
        "emo:悲伤·沮丧": -1.026,
        "emo:惊讶·震惊": 0.824,
        "emo:无奈·苦笑": 1.5634,
        "emo:温柔·微笑": 1.1929,
        "emo:焦急·紧张": -0.4624,
        "emo:生气·不悦": 0.3854,
        "emo:调侃·坏笑": 0.8426,
        "emo:高兴·大笑": 0.9184,
        "exc_cnt": -0.3125,
        "exc_ge1": -0.4352,
        "exc_ge2": -0.5762,
        "long_spoken": 0.1591,
        "next_emo:亲密·恋慕": -0.5767,
        "next_emo:发呆·无表情": 0.2776,
        "next_emo:困惑·为难": 1.2408,
        "next_emo:害羞·羞耻": -0.8658,
        "next_emo:思考·认真": 0.1188,
        "next_emo:悲伤·沮丧": -1.3426,
        "next_emo:惊讶·震惊": 0.3157,
        "next_emo:无奈·苦笑": 1.0527,
        "next_emo:温柔·微笑": 1.2155,
        "next_emo:焦急·紧张": -0.1386,
        "next_emo:生气·不悦": -0.0762,
        "next_emo:调侃·坏笑": 0.4939,
        "next_emo:高兴·大笑": -0.3701,
        "pf:01_傲娇大小姐": 0.3307,
        "pf:02_暴躁不良少女": 0.3068,
        "pf:03_元气笨蛋": -0.5733,
        "pf:04_小恶魔学妹": 0.2957,
        "pf:05_三无少女": -1.556,
        "pf:06_冷面毒舌天才": 1.6376,
        "pf:07_温柔大姐姐": 0.1743,
        "pf:08_微笑腹黑优等生": 0.3128,
        "pf:09_社恐文学少女": 0.2903,
        "pf:10_重度依存病娇": 0.0639,
        "pf:11_妄想中二病少女": 0.5543,
        "pf:12_傲慢魔王反派": 1.0504,
        "pf:13_营业偶像Vtuber": 0.8076,
        "pf:14_疲惫职场社畜前辈": 0.5526,
        "pf:15_兽耳娘忠犬系": 0.8016,
        "pf:16_古风巫女": -0.0063,
        "pid:dandere": 0.2903,
        "pid:default": 0.5526,
        "pid:genki": 0.6403,
        "pid:kuudere": -0.0843,
        "pid:mesugaki": 0.2957,
        "pid:ojousama_polite": 0.4375,
        "pid:oneesan": 0.1743,
        "pid:tsundere": 0.8983,
        "pid:yandere": 0.0639,
        "prev_emo:亲密·恋慕": -0.071,
        "prev_emo:发呆·无表情": -1.4481,
        "prev_emo:困惑·为难": 1.14,
        "prev_emo:害羞·羞耻": -0.6044,
        "prev_emo:思考·认真": 0.5623,
        "prev_emo:悲伤·沮丧": -0.1645,
        "prev_emo:惊讶·震惊": -0.035,
        "prev_emo:无奈·苦笑": 1.1081,
        "prev_emo:温柔·微笑": 0.4577,
        "prev_emo:焦急·紧张": 0.0667,
        "prev_emo:生气·不悦": -0.3109,
        "prev_emo:调侃·坏笑": -0.2327,
        "prev_emo:高兴·大笑": -0.8538,
        "qst_ge1": 0.0563,
        "short_ell": 0.107,
        "short_exc": -0.1697,
        "stutter": 0.0298,
        "tilde_heart": 0.2742,
        "tt:dialogue": 0.5812,
        "tt:human_sfx": -0.938,
        "tt:thought": 0.5156
      },
      "fast": {
        "act_fast": 0.242,
        "act_fast_cnt": -0.0837,
        "act_slow": -0.2515,
        "act_slow_cnt": -0.0658,
        "act_vfast": -0.0974,
        "act_vslow": 0.0385,
        "bias": 0.037,
        "blush:0": 0.1954,
        "blush:1": -0.1475,
        "double_exc": -0.297,
        "dsh_exc": 0.0731,
        "ell_cnt": -0.2105,
        "ell_density": -0.3646,
        "ell_end": 0.0519,
        "ell_ge2": -0.3974,
        "ell_start": -0.1414,
        "emo:亲密·恋慕": -0.4583,
        "emo:发呆·无表情": -0.8731,
        "emo:困惑·为难": -0.6407,
        "emo:害羞·羞耻": 0.4957,
        "emo:思考·认真": -0.5399,
        "emo:悲伤·沮丧": -1.1571,
        "emo:惊讶·震惊": 1.0332,
        "emo:无奈·苦笑": -1.3467,
        "emo:温柔·微笑": -0.9343,
        "emo:焦急·紧张": 1.1675,
        "emo:生气·不悦": 0.7074,
        "emo:调侃·坏笑": 0.3706,
        "emo:高兴·大笑": 1.8462,
        "exc_cnt": 0.2633,
        "exc_ge1": 1.564,
        "exc_ge2": 0.1146,
        "long_spoken": 0.1903,
        "next_emo:亲密·恋慕": -0.0095,
        "next_emo:发呆·无表情": -0.2017,
        "next_emo:困惑·为难": 0.7556,
        "next_emo:害羞·羞耻": 0.9734,
        "next_emo:思考·认真": -0.3465,
        "next_emo:悲伤·沮丧": 1.6116,
        "next_emo:惊讶·震惊": 0.1235,
        "next_emo:无奈·苦笑": -0.7879,
        "next_emo:温柔·微笑": -0.0888,
        "next_emo:焦急·紧张": 0.2492,
        "next_emo:生气·不悦": -0.1794,
        "next_emo:调侃·坏笑": -0.2564,
        "next_emo:高兴·大笑": -0.0187,
        "pf:01_傲娇大小姐": 0.2893,
        "pf:02_暴躁不良少女": 0.7198,
        "pf:03_元气笨蛋": 0.0957,
        "pf:04_小恶魔学妹": 0.081,
        "pf:05_三无少女": -0.3068,
        "pf:06_冷面毒舌天才": -0.1144,
        "pf:07_温柔大姐姐": -0.5851,
        "pf:09_社恐文学少女": -0.1158,
        "pf:10_重度依存病娇": 0.1799,
        "pf:11_妄想中二病少女": -0.9851,
        "pf:12_傲慢魔王反派": -0.9089,
        "pf:13_营业偶像Vtuber": -0.0872,
        "pf:14_疲惫职场社畜前辈": 0.1788,
        "pf:15_兽耳娘忠犬系": 0.9475,
        "pf:16_古风巫女": 0.8387,
        "pid:dandere": -0.1158,
        "pid:default": 0.1788,
        "pid:genki": 0.0376,
        "pid:kuudere": 0.233,
        "pid:mesugaki": 0.081,
        "pid:ojousama_polite": 0.1941,
        "pid:oneesan": -0.5851,
        "pid:tsundere": -0.1372,
        "pid:yandere": 0.1799,
        "prev_emo:亲密·恋慕": -0.2805,
        "prev_emo:发呆·无表情": 0.7413,
        "prev_emo:困惑·为难": -0.2173,
        "prev_emo:害羞·羞耻": 0.5065,
        "prev_emo:思考·认真": -0.3735,
        "prev_emo:悲伤·沮丧": 0.7013,
        "prev_emo:惊讶·震惊": -0.2065,
        "prev_emo:无奈·苦笑": -0.4558,
        "prev_emo:温柔·微笑": 0.9346,
        "prev_emo:焦急·紧张": -0.0302,
        "prev_emo:生气·不悦": 0.862,
        "prev_emo:调侃·坏笑": 0.0434,
        "prev_emo:高兴·大笑": 0.6251,
        "qst_ge1": 0.0692,
        "short_ell": -0.1094,
        "short_exc": 0.346,
        "stutter": 0.0121,
        "tilde_heart": 0.0079,
        "tt:dialogue": -0.0438,
        "tt:human_sfx": -0.8411,
        "tt:thought": 0.3945
      },
      "very_fast": {
        "act_fast": 0.5337,
        "act_fast_cnt": 0.3621,
        "act_slow": -0.1611,
        "act_slow_cnt": -0.089,
        "act_vfast": 0.1553,
        "act_vslow": -0.1212,
        "bias": -0.2372,
        "blush:0": -0.0554,
        "blush:1": -0.529,
        "double_exc": 0.6668,
        "dsh_exc": 0.5354,
        "ell_cnt": -0.2637,
        "ell_density": -1.0229,
        "ell_end": -0.2693,
        "ell_ge2": -0.0415,
        "ell_start": -0.206,
        "emo:亲密·恋慕": -0.651,
        "emo:发呆·无表情": -0.2134,
        "emo:困惑·为难": -0.4854,
        "emo:害羞·羞耻": 0.4095,
        "emo:思考·认真": -1.6429,
        "emo:悲伤·沮丧": 0.3736,
        "emo:惊讶·震惊": 1.2906,
        "emo:无奈·苦笑": -0.2308,
        "emo:温柔·微笑": -1.0112,
        "emo:焦急·紧张": 1.24,
        "emo:生气·不悦": 0.4042,
        "emo:调侃·坏笑": -1.1118,
        "emo:高兴·大笑": -0.0513,
        "exc_cnt": 0.8069,
        "exc_ge1": 0.9399,
        "exc_ge2": 1.1745,
        "long_spoken": 0.1186,
        "next_emo:亲密·恋慕": 0.4038,
        "next_emo:发呆·无表情": -0.2022,
        "next_emo:困惑·为难": -0.3557,
        "next_emo:害羞·羞耻": 0.2588,
        "next_emo:思考·认真": -0.7869,
        "next_emo:悲伤·沮丧": -0.6618,
        "next_emo:惊讶·震惊": 0.5048,
        "next_emo:无奈·苦笑": 0.384,
        "next_emo:温柔·微笑": 0.1809,
        "next_emo:焦急·紧张": 0.723,
        "next_emo:生气·不悦": -0.7514,
        "next_emo:调侃·坏笑": -0.5579,
        "next_emo:高兴·大笑": 0.9908,
        "pf:01_傲娇大小姐": -0.2133,
        "pf:02_暴躁不良少女": 0.2274,
        "pf:03_元气笨蛋": 0.0755,
        "pf:04_小恶魔学妹": -0.301,
        "pf:05_三无少女": -0.5323,
        "pf:07_温柔大姐姐": -0.3964,
        "pf:08_微笑腹黑优等生": 0.0145,
        "pf:09_社恐文学少女": -0.0169,
        "pf:10_重度依存病娇": -0.0077,
        "pf:11_妄想中二病少女": 0.326,
        "pf:12_傲慢魔王反派": -1.2333,
        "pf:13_营业偶像Vtuber": -0.6214,
        "pf:14_疲惫职场社畜前辈": -0.092,
        "pf:15_兽耳娘忠犬系": 0.4209,
        "pf:16_古风巫女": -0.0115,
        "pid:dandere": -0.0169,
        "pid:default": -0.092,
        "pid:genki": 0.0384,
        "pid:kuudere": -0.302,
        "pid:mesugaki": -0.301,
        "pid:ojousama_polite": -0.1386,
        "pid:oneesan": -0.3964,
        "pid:tsundere": -0.6757,
        "pid:yandere": -0.0077,
        "prev_emo:亲密·恋慕": -0.4195,
        "prev_emo:发呆·无表情": -0.2265,
        "prev_emo:困惑·为难": -0.4305,
        "prev_emo:害羞·羞耻": 0.1625,
        "prev_emo:思考·认真": -0.1756,
        "prev_emo:悲伤·沮丧": -0.4262,
        "prev_emo:惊讶·震惊": 0.8141,
        "prev_emo:无奈·苦笑": -0.2502,
        "prev_emo:温柔·微笑": -0.7174,
        "prev_emo:焦急·紧张": 0.3996,
        "prev_emo:生气·不悦": -0.2038,
        "prev_emo:调侃·坏笑": 0.0618,
        "prev_emo:高兴·大笑": 0.5225,
        "qst_ge1": 0.0724,
        "short_ell": -0.0856,
        "short_exc": 0.0597,
        "stutter": 0.2955,
        "tilde_heart": -0.2236,
        "tt:dialogue": -0.2019,
        "tt:human_sfx": -0.3121,
        "tt:thought": -0.1876
      }
    }
  }
};
