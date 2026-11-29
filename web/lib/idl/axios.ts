/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/axios.json`.
 */
export type Axios = {
  "address": "9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT",
  "metadata": {
    "name": "axios",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
    {
      "name": "attestPrice",
      "discriminator": [
        47,
        211,
        127,
        29,
        91,
        178,
        117,
        133
      ],
      "accounts": [
        {
          "name": "agent",
          "writable": true,
          "signer": true
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          },
          "relations": [
            "product",
            "policy"
          ]
        },
        {
          "name": "product",
          "writable": true
        },
        {
          "name": "policy",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  103,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "product.merchant",
                "account": "product"
              },
              {
                "kind": "account",
                "path": "agent"
              }
            ]
          }
        },
        {
          "name": "point",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  105,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "product"
              },
              {
                "kind": "account",
                "path": "product.pointCount",
                "account": "product"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "agentBudget",
          "docs": [
            "Empty (never set) means no extra cap; otherwise enforce_budget checks owner and discriminator.",
            "Last on purpose: the pre-budget program ignores a trailing account, so new clients work on both."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  117,
                  100,
                  103,
                  101,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "policy"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "observed",
          "type": "u64"
        },
        {
          "name": "evidence",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        }
      ]
    },
    {
      "name": "buy",
      "discriminator": [
        102,
        6,
        61,
        18,
        1,
        218,
        235,
        234
      ],
      "accounts": [
        {
          "name": "buyer",
          "writable": true,
          "signer": true
        },
        {
          "name": "merchant",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          },
          "relations": [
            "product"
          ]
        },
        {
          "name": "product"
        },
        {
          "name": "vault"
        },
        {
          "name": "buyerAta",
          "writable": true
        },
        {
          "name": "proceeds",
          "writable": true
        },
        {
          "name": "receipt",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  99,
                  101,
                  105,
                  112,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "product"
              },
              {
                "kind": "account",
                "path": "buyer"
              },
              {
                "kind": "arg",
                "path": "nonce"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "nonce",
          "type": "u64"
        },
        {
          "name": "expectedPrice",
          "type": "u64"
        },
        {
          "name": "claimDelegate",
          "type": {
            "option": "pubkey"
          }
        }
      ]
    },
    {
      "name": "claim",
      "discriminator": [
        62,
        198,
        214,
        193,
        213,
        159,
        108,
        210
      ],
      "accounts": [
        {
          "name": "signer",
          "signer": true
        },
        {
          "name": "merchant",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          },
          "relations": [
            "receipt"
          ]
        },
        {
          "name": "product",
          "relations": [
            "receipt"
          ]
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "receipt",
          "writable": true
        },
        {
          "name": "point",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  105,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "receipt.product",
                "account": "receipt"
              },
              {
                "kind": "account",
                "path": "point.index",
                "account": "pricePoint"
              }
            ]
          }
        },
        {
          "name": "buyerAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "receipt.buyer",
                "account": "receipt"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "merchant.mint",
                "account": "merchant"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "closeReceipt",
      "discriminator": [
        126,
        254,
        244,
        203,
        124,
        164,
        134,
        89
      ],
      "accounts": [
        {
          "name": "closer",
          "signer": true
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          }
        },
        {
          "name": "buyer",
          "writable": true,
          "relations": [
            "receipt"
          ]
        },
        {
          "name": "receipt",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "expire",
      "discriminator": [
        243,
        83,
        205,
        58,
        57,
        201,
        247,
        146
      ],
      "accounts": [
        {
          "name": "cranker",
          "signer": true
        },
        {
          "name": "merchant",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          },
          "relations": [
            "receipt"
          ]
        },
        {
          "name": "receipt",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "fundVault",
      "discriminator": [
        26,
        33,
        207,
        242,
        119,
        108,
        134,
        73
      ],
      "accounts": [
        {
          "name": "funder",
          "signer": true
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "funderAta",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "grantAgent",
      "discriminator": [
        204,
        172,
        176,
        190,
        217,
        230,
        95,
        23
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true,
          "relations": [
            "merchant"
          ]
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          }
        },
        {
          "name": "policy",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  103,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant"
              },
              {
                "kind": "arg",
                "path": "agent"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "agent",
          "type": "pubkey"
        },
        {
          "name": "maxDropBps",
          "type": "u16"
        },
        {
          "name": "cooldownSecs",
          "type": "i64"
        }
      ]
    },
    {
      "name": "grantSession",
      "discriminator": [
        205,
        196,
        56,
        227,
        18,
        85,
        212,
        61
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true,
          "relations": [
            "merchant"
          ]
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          }
        },
        {
          "name": "session",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  101,
                  115,
                  115,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "merchant"
              },
              {
                "kind": "arg",
                "path": "sessionKey"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "sessionKey",
          "type": "pubkey"
        },
        {
          "name": "maxCutBps",
          "type": "u16"
        },
        {
          "name": "minPrice",
          "type": "u64"
        },
        {
          "name": "expiresAt",
          "type": "i64"
        },
        {
          "name": "cooldownSecs",
          "type": "i64"
        },
        {
          "name": "maxUses",
          "type": "u32"
        }
      ]
    },
    {
      "name": "initializeMerchant",
      "discriminator": [
        7,
        90,
        74,
        38,
        99,
        111,
        142,
        77
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "mint"
        },
        {
          "name": "merchant",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "authority"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant"
              }
            ]
          }
        },
        {
          "name": "proceeds",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "authority"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "claimGraceSecs",
          "type": "i64"
        }
      ]
    },
    {
      "name": "listProduct",
      "discriminator": [
        12,
        45,
        11,
        73,
        197,
        181,
        112,
        118
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true,
          "relations": [
            "merchant"
          ]
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          }
        },
        {
          "name": "product",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  100,
                  117,
                  99,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant"
              },
              {
                "kind": "arg",
                "path": "sku"
              }
            ]
          }
        },
        {
          "name": "point",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  105,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "product"
              },
              {
                "kind": "const",
                "value": [
                  0,
                  0,
                  0,
                  0,
                  0,
                  0,
                  0,
                  0
                ]
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "sku",
          "type": {
            "array": [
              "u8",
              16
            ]
          }
        },
        {
          "name": "price",
          "type": "u64"
        },
        {
          "name": "capBps",
          "type": "u16"
        },
        {
          "name": "windowSecs",
          "type": "i64"
        }
      ]
    },
    {
      "name": "revokeSession",
      "discriminator": [
        86,
        92,
        198,
        120,
        144,
        2,
        7,
        194
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "merchant"
          ]
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          },
          "relations": [
            "session"
          ]
        },
        {
          "name": "session",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "setAgentBudget",
      "discriminator": [
        77,
        32,
        192,
        95,
        145,
        223,
        32,
        125
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true,
          "relations": [
            "merchant"
          ]
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          },
          "relations": [
            "policy"
          ]
        },
        {
          "name": "policy",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  103,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant"
              },
              {
                "kind": "account",
                "path": "policy.agent",
                "account": "agentPolicy"
              }
            ]
          }
        },
        {
          "name": "budget",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  117,
                  100,
                  103,
                  101,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "policy"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "maxReserved",
          "type": "u64"
        },
        {
          "name": "maxAttestsPerDay",
          "type": "u32"
        }
      ]
    },
    {
      "name": "setClaimDelegate",
      "discriminator": [
        227,
        191,
        177,
        221,
        167,
        40,
        47,
        138
      ],
      "accounts": [
        {
          "name": "buyer",
          "signer": true,
          "relations": [
            "receipt"
          ]
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          }
        },
        {
          "name": "receipt",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "delegate",
          "type": {
            "option": "pubkey"
          }
        }
      ]
    },
    {
      "name": "setPrice",
      "discriminator": [
        16,
        19,
        182,
        8,
        149,
        83,
        72,
        181
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true,
          "relations": [
            "merchant"
          ]
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          },
          "relations": [
            "product"
          ]
        },
        {
          "name": "product",
          "writable": true
        },
        {
          "name": "point",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  105,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "product"
              },
              {
                "kind": "account",
                "path": "product.pointCount",
                "account": "product"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "newPrice",
          "type": "u64"
        }
      ]
    },
    {
      "name": "setPriceSession",
      "discriminator": [
        14,
        88,
        246,
        127,
        166,
        200,
        139,
        220
      ],
      "accounts": [
        {
          "name": "sessionKey",
          "writable": true,
          "signer": true,
          "relations": [
            "session"
          ]
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          },
          "relations": [
            "session",
            "product"
          ]
        },
        {
          "name": "session",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  101,
                  115,
                  115,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "merchant"
              },
              {
                "kind": "account",
                "path": "sessionKey"
              }
            ]
          }
        },
        {
          "name": "product",
          "writable": true
        },
        {
          "name": "point",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  105,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "product"
              },
              {
                "kind": "account",
                "path": "product.pointCount",
                "account": "product"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "newPrice",
          "type": "u64"
        }
      ]
    },
    {
      "name": "setTerms",
      "discriminator": [
        198,
        18,
        197,
        226,
        220,
        230,
        87,
        173
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "merchant"
          ]
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          },
          "relations": [
            "product"
          ]
        },
        {
          "name": "product",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "capBps",
          "type": "u16"
        },
        {
          "name": "windowSecs",
          "type": "i64"
        },
        {
          "name": "active",
          "type": "bool"
        }
      ]
    },
    {
      "name": "updateAgent",
      "discriminator": [
        85,
        2,
        178,
        9,
        119,
        139,
        102,
        164
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "merchant"
          ]
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          },
          "relations": [
            "policy"
          ]
        },
        {
          "name": "policy",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  103,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant"
              },
              {
                "kind": "account",
                "path": "policy.agent",
                "account": "agentPolicy"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "maxDropBps",
          "type": "u16"
        },
        {
          "name": "cooldownSecs",
          "type": "i64"
        },
        {
          "name": "active",
          "type": "bool"
        }
      ]
    },
    {
      "name": "withdrawAvailable",
      "discriminator": [
        145,
        100,
        91,
        136,
        108,
        149,
        60,
        134
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "merchant"
          ]
        },
        {
          "name": "merchant",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  101,
                  114,
                  99,
                  104,
                  97,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant.authority",
                "account": "merchant"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "relations": [
            "merchant"
          ]
        },
        {
          "name": "proceeds",
          "writable": true,
          "relations": [
            "merchant"
          ]
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "agentBudget",
      "discriminator": [
        235,
        116,
        220,
        20,
        119,
        72,
        229,
        139
      ]
    },
    {
      "name": "agentPolicy",
      "discriminator": [
        148,
        193,
        218,
        129,
        21,
        96,
        195,
        77
      ]
    },
    {
      "name": "merchant",
      "discriminator": [
        71,
        235,
        30,
        40,
        231,
        21,
        32,
        64
      ]
    },
    {
      "name": "pricePoint",
      "discriminator": [
        238,
        51,
        18,
        156,
        55,
        41,
        14,
        249
      ]
    },
    {
      "name": "priceSession",
      "discriminator": [
        66,
        236,
        22,
        222,
        27,
        242,
        181,
        34
      ]
    },
    {
      "name": "product",
      "discriminator": [
        102,
        76,
        55,
        251,
        38,
        73,
        224,
        229
      ]
    },
    {
      "name": "receipt",
      "discriminator": [
        39,
        154,
        73,
        106,
        80,
        102,
        145,
        153
      ]
    }
  ],
  "events": [
    {
      "name": "agentBudgetSet",
      "discriminator": [
        223,
        166,
        142,
        92,
        218,
        134,
        122,
        202
      ]
    },
    {
      "name": "agentGranted",
      "discriminator": [
        17,
        82,
        198,
        52,
        105,
        189,
        164,
        212
      ]
    },
    {
      "name": "agentUpdated",
      "discriminator": [
        210,
        179,
        162,
        250,
        123,
        250,
        210,
        166
      ]
    },
    {
      "name": "delegateSet",
      "discriminator": [
        103,
        126,
        239,
        131,
        201,
        31,
        212,
        253
      ]
    },
    {
      "name": "priceAttested",
      "discriminator": [
        211,
        56,
        224,
        100,
        215,
        82,
        198,
        184
      ]
    },
    {
      "name": "priceSet",
      "discriminator": [
        152,
        186,
        196,
        72,
        117,
        210,
        36,
        160
      ]
    },
    {
      "name": "productListed",
      "discriminator": [
        56,
        223,
        22,
        115,
        220,
        21,
        154,
        238
      ]
    },
    {
      "name": "rebateClaimed",
      "discriminator": [
        225,
        106,
        198,
        84,
        60,
        69,
        42,
        135
      ]
    },
    {
      "name": "receiptClosed",
      "discriminator": [
        127,
        232,
        161,
        69,
        46,
        187,
        159,
        188
      ]
    },
    {
      "name": "receiptExpired",
      "discriminator": [
        207,
        17,
        187,
        60,
        44,
        135,
        171,
        74
      ]
    },
    {
      "name": "receiptIssued",
      "discriminator": [
        233,
        140,
        157,
        214,
        59,
        46,
        229,
        231
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "unauthorized",
      "msg": "Signer is not authorized"
    },
    {
      "code": 6001,
      "name": "agentInactive",
      "msg": "Agent policy is inactive"
    },
    {
      "code": 6002,
      "name": "attestBelowFloor",
      "msg": "Attested price is below the policy floor"
    },
    {
      "code": 6003,
      "name": "attestCooldown",
      "msg": "Agent attestation cooldown has not elapsed"
    },
    {
      "code": 6004,
      "name": "invalidTerms",
      "msg": "Invalid terms"
    },
    {
      "code": 6005,
      "name": "invalidPrice",
      "msg": "Invalid price"
    },
    {
      "code": 6006,
      "name": "priceChanged",
      "msg": "Product price changed"
    },
    {
      "code": 6007,
      "name": "productInactive",
      "msg": "Product is inactive"
    },
    {
      "code": 6008,
      "name": "insufficientAvailable",
      "msg": "Insufficient available vault balance"
    },
    {
      "code": 6009,
      "name": "notOpen",
      "msg": "Receipt is not open"
    },
    {
      "code": 6010,
      "name": "pointBeforePurchase",
      "msg": "Price point predates the purchase"
    },
    {
      "code": 6011,
      "name": "dropOutsideWindow",
      "msg": "Price drop is outside the protection window"
    },
    {
      "code": 6012,
      "name": "claimWindowClosed",
      "msg": "Claim window is closed"
    },
    {
      "code": 6013,
      "name": "noPriceDrop",
      "msg": "No price drop"
    },
    {
      "code": 6014,
      "name": "nothingToClaim",
      "msg": "Nothing to claim"
    },
    {
      "code": 6015,
      "name": "notExpiredYet",
      "msg": "Receipt has not expired yet"
    },
    {
      "code": 6016,
      "name": "exceedsAvailable",
      "msg": "Amount exceeds available vault balance"
    },
    {
      "code": 6017,
      "name": "mathOverflow",
      "msg": "Math overflow"
    },
    {
      "code": 6018,
      "name": "exposureCapExceeded",
      "msg": "Merchant reserved exceeds the agent's exposure cap"
    },
    {
      "code": 6019,
      "name": "dailyAttestLimit",
      "msg": "Agent daily attestation limit reached"
    },
    {
      "code": 6020,
      "name": "sessionInactive",
      "msg": "Price session is revoked"
    },
    {
      "code": 6021,
      "name": "sessionExpired",
      "msg": "Price session has expired"
    },
    {
      "code": 6022,
      "name": "sessionBelowFloor",
      "msg": "Price is below the session floor"
    },
    {
      "code": 6023,
      "name": "sessionCooldown",
      "msg": "Price session cooldown has not elapsed"
    },
    {
      "code": 6024,
      "name": "sessionUsesExhausted",
      "msg": "Price session uses exhausted"
    },
    {
      "code": 6025,
      "name": "sessionCannotRaise",
      "msg": "A price session can only cut the price"
    }
  ],
  "types": [
    {
      "name": "agentBudget",
      "docs": [
        "Seeds `[\"budget\", agent_policy]`, 65 bytes. Optional exposure cap on one agent, set by the merchant.",
        "A separate account so the live AgentPolicy layout stays unchanged."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "policy",
            "type": "pubkey"
          },
          {
            "name": "maxReserved",
            "docs": [
              "tUSDC base units: the agent may attest only while merchant.reserved <= max_reserved."
            ],
            "type": "u64"
          },
          {
            "name": "maxAttestsPerDay",
            "docs": [
              "0 = unlimited."
            ],
            "type": "u32"
          },
          {
            "name": "dayStart",
            "docs": [
              "Start of the current UTC day window."
            ],
            "type": "i64"
          },
          {
            "name": "attestsToday",
            "type": "u32"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "agentBudgetSet",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "policy",
            "type": "pubkey"
          },
          {
            "name": "budget",
            "type": "pubkey"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "maxReserved",
            "type": "u64"
          },
          {
            "name": "maxAttestsPerDay",
            "type": "u32"
          }
        ]
      }
    },
    {
      "name": "agentGranted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "policy",
            "type": "pubkey"
          },
          {
            "name": "agent",
            "type": "pubkey"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "maxDropBps",
            "type": "u16"
          },
          {
            "name": "cooldownSecs",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "agentPolicy",
      "docs": [
        "Seeds `[\"agent\", merchant, agent]`, 100 bytes."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "agent",
            "type": "pubkey"
          },
          {
            "name": "maxDropBps",
            "type": "u16"
          },
          {
            "name": "cooldownSecs",
            "type": "i64"
          },
          {
            "name": "lastAttestTs",
            "type": "i64"
          },
          {
            "name": "attestCount",
            "type": "u64"
          },
          {
            "name": "active",
            "type": "bool"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "agentUpdated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "policy",
            "type": "pubkey"
          },
          {
            "name": "agent",
            "type": "pubkey"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "maxDropBps",
            "type": "u16"
          },
          {
            "name": "cooldownSecs",
            "type": "i64"
          },
          {
            "name": "active",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "delegateSet",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "receipt",
            "type": "pubkey"
          },
          {
            "name": "buyer",
            "type": "pubkey"
          },
          {
            "name": "delegate",
            "docs": [
              "Pubkey::default() means the delegate was removed."
            ],
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "merchant",
      "docs": [
        "Seeds `[\"merchant\", authority]`, 162 bytes."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "proceeds",
            "type": "pubkey"
          },
          {
            "name": "reserved",
            "type": "u64"
          },
          {
            "name": "totalPaid",
            "type": "u64"
          },
          {
            "name": "claimGraceSecs",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "priceAttested",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "product",
            "type": "pubkey"
          },
          {
            "name": "point",
            "type": "pubkey"
          },
          {
            "name": "policy",
            "type": "pubkey"
          },
          {
            "name": "agent",
            "type": "pubkey"
          },
          {
            "name": "index",
            "type": "u64"
          },
          {
            "name": "observed",
            "type": "u64"
          },
          {
            "name": "productPrice",
            "type": "u64"
          },
          {
            "name": "evidence",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "ts",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "pricePoint",
      "docs": [
        "Seeds `[\"point\", product, index.to_le_bytes()]`, 130 bytes. Never written after creation."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "product",
            "type": "pubkey"
          },
          {
            "name": "index",
            "type": "u64"
          },
          {
            "name": "price",
            "type": "u64"
          },
          {
            "name": "ts",
            "type": "i64"
          },
          {
            "name": "source",
            "type": {
              "defined": {
                "name": "priceSource"
              }
            }
          },
          {
            "name": "signer",
            "type": "pubkey"
          },
          {
            "name": "evidence",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "priceSession",
      "docs": [
        "Seeds `[\"session\", merchant, session_key]`, 116 bytes. A hot key allowed bounded price changes."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "sessionKey",
            "type": "pubkey"
          },
          {
            "name": "maxCutBps",
            "docs": [
              "Max cut per call, relative to the product's current price."
            ],
            "type": "u16"
          },
          {
            "name": "minPrice",
            "docs": [
              "Absolute floor for any price the session sets."
            ],
            "type": "u64"
          },
          {
            "name": "expiresAt",
            "type": "i64"
          },
          {
            "name": "active",
            "type": "bool"
          },
          {
            "name": "uses",
            "type": "u32"
          },
          {
            "name": "cooldownSecs",
            "docs": [
              "Min seconds between session price changes."
            ],
            "type": "i64"
          },
          {
            "name": "lastSetTs",
            "type": "i64"
          },
          {
            "name": "maxUses",
            "docs": [
              "Lifetime cap on `uses`; 0 = unlimited."
            ],
            "type": "u32"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "priceSet",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "product",
            "type": "pubkey"
          },
          {
            "name": "point",
            "type": "pubkey"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "index",
            "type": "u64"
          },
          {
            "name": "oldPrice",
            "type": "u64"
          },
          {
            "name": "newPrice",
            "type": "u64"
          },
          {
            "name": "ts",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "priceSource",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "store"
          },
          {
            "name": "oracle"
          }
        ]
      }
    },
    {
      "name": "product",
      "docs": [
        "Seeds `[\"product\", merchant, sku]`, 84 bytes."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "sku",
            "type": {
              "array": [
                "u8",
                16
              ]
            }
          },
          {
            "name": "price",
            "type": "u64"
          },
          {
            "name": "capBps",
            "type": "u16"
          },
          {
            "name": "windowSecs",
            "type": "i64"
          },
          {
            "name": "pointCount",
            "type": "u64"
          },
          {
            "name": "active",
            "type": "bool"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "productListed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "product",
            "type": "pubkey"
          },
          {
            "name": "point",
            "type": "pubkey"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "sku",
            "type": {
              "array": [
                "u8",
                16
              ]
            }
          },
          {
            "name": "price",
            "type": "u64"
          },
          {
            "name": "capBps",
            "type": "u16"
          },
          {
            "name": "windowSecs",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "rebateClaimed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "product",
            "type": "pubkey"
          },
          {
            "name": "receipt",
            "type": "pubkey"
          },
          {
            "name": "buyer",
            "type": "pubkey"
          },
          {
            "name": "signer",
            "type": "pubkey"
          },
          {
            "name": "point",
            "type": "pubkey"
          },
          {
            "name": "pointIndex",
            "type": "u64"
          },
          {
            "name": "payout",
            "type": "u64"
          },
          {
            "name": "paid",
            "type": "u64"
          },
          {
            "name": "settled",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "receipt",
      "docs": [
        "Seeds `[\"receipt\", product, buyer, nonce.to_le_bytes()]`, 202 bytes."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "product",
            "type": "pubkey"
          },
          {
            "name": "buyer",
            "type": "pubkey"
          },
          {
            "name": "nonce",
            "type": "u64"
          },
          {
            "name": "pricePaid",
            "type": "u64"
          },
          {
            "name": "maxRebate",
            "type": "u64"
          },
          {
            "name": "paid",
            "type": "u64"
          },
          {
            "name": "reserved",
            "type": "u64"
          },
          {
            "name": "firstPoint",
            "type": "u64"
          },
          {
            "name": "purchaseTs",
            "type": "i64"
          },
          {
            "name": "deadlineTs",
            "type": "i64"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "receiptStatus"
              }
            }
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "claimDelegate",
            "docs": [
              "Pubkey::default() = none. Not an Option: it must stay 32 bytes at offset 170 (D8)."
            ],
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "receiptClosed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "receipt",
            "type": "pubkey"
          },
          {
            "name": "buyer",
            "type": "pubkey"
          },
          {
            "name": "closer",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "receiptExpired",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "product",
            "type": "pubkey"
          },
          {
            "name": "receipt",
            "type": "pubkey"
          },
          {
            "name": "buyer",
            "type": "pubkey"
          },
          {
            "name": "cranker",
            "type": "pubkey"
          },
          {
            "name": "released",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "receiptIssued",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "product",
            "type": "pubkey"
          },
          {
            "name": "receipt",
            "type": "pubkey"
          },
          {
            "name": "buyer",
            "type": "pubkey"
          },
          {
            "name": "nonce",
            "type": "u64"
          },
          {
            "name": "pricePaid",
            "type": "u64"
          },
          {
            "name": "maxRebate",
            "type": "u64"
          },
          {
            "name": "firstPoint",
            "type": "u64"
          },
          {
            "name": "deadlineTs",
            "type": "i64"
          },
          {
            "name": "claimDelegate",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "receiptStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "open"
          },
          {
            "name": "settled"
          },
          {
            "name": "expired"
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "agentSeed",
      "type": "bytes",
      "value": "[97, 103, 101, 110, 116]"
    },
    {
      "name": "bpsDenom",
      "type": "u64",
      "value": "10000"
    },
    {
      "name": "budgetSeed",
      "type": "bytes",
      "value": "[98, 117, 100, 103, 101, 116]"
    },
    {
      "name": "maxCapBps",
      "type": "u16",
      "value": "5000"
    },
    {
      "name": "maxDropBps",
      "type": "u16",
      "value": "5000"
    },
    {
      "name": "maxGrace",
      "type": "i64",
      "value": "2592000"
    },
    {
      "name": "maxWindow",
      "type": "i64",
      "value": "7776000"
    },
    {
      "name": "merchantSeed",
      "type": "bytes",
      "value": "[109, 101, 114, 99, 104, 97, 110, 116]"
    },
    {
      "name": "minCapBps",
      "type": "u16",
      "value": "1"
    },
    {
      "name": "minWindow",
      "type": "i64",
      "value": "60"
    },
    {
      "name": "pointSeed",
      "type": "bytes",
      "value": "[112, 111, 105, 110, 116]"
    },
    {
      "name": "productSeed",
      "type": "bytes",
      "value": "[112, 114, 111, 100, 117, 99, 116]"
    },
    {
      "name": "receiptSeed",
      "type": "bytes",
      "value": "[114, 101, 99, 101, 105, 112, 116]"
    },
    {
      "name": "sessionSeed",
      "type": "bytes",
      "value": "[115, 101, 115, 115, 105, 111, 110]"
    },
    {
      "name": "vaultSeed",
      "type": "bytes",
      "value": "[118, 97, 117, 108, 116]"
    }
  ]
};
