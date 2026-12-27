# My Proxy Hub

自用 **Mihomo** 规则与覆写配置（FlClash / mihomosh）

![Bun](https://img.shields.io/badge/Bun-build-fbf0df)
[![jsdelivr stats](https://data.jsdelivr.com/v1/package/gh/naseele-vollerei/my-proxy-hub/badge?style=rounded)](https://www.jsdelivr.com/package/gh/naseele-vollerei/my-proxy-hub)

## 规则列表

> `cn-all` 由上游 `cn` 与 `geolocation-cn` 合并去重生成，同时产出 domain 与 ipcidr，并已排除单独的 `cn` 与 `geolocation-cn`。

| Topic | Desc | Format |
| --- | --- | --- |
| `private` | 私有地址 | DOMAIN、IPCIDR |
| `fakeip-filter` | Fake-IP 过滤 | DOMAIN |
| `connectivity-check` | 联网连通性检测 | DOMAIN |
| `category-ads` | 广告与追踪 | DOMAIN |
| `bilibili` | 哔哩哔哩 | DOMAIN、IPCIDR |
| `douyin` | 抖音 | DOMAIN |
| `cn-all` | CN（合并 `cn` + `geolocation-cn`） | DOMAIN、IPCIDR |
| `games-cn` | CN 游戏服务 | DOMAIN |
| `games-download-cn` | CN 游戏下载 | DOMAIN |
| `synology` | 群晖 NAS 服务 | DOMAIN |
| `apple-cn` | Apple CN | DOMAIN |
| `nvidia-cn` | NVIDIA CN | DOMAIN |
| `microsoft-cn` | Microsoft CN | DOMAIN |
| `ai` | AI 服务 | DOMAIN |
| `github` | GitHub | DOMAIN |
| `apple` | Apple | DOMAIN、IPCIDR |
| `googlefcm` | Google FCM 推送 | DOMAIN |
| `google` | Google | DOMAIN、IPCIDR |
| `microsoft` | Microsoft | DOMAIN、IPCIDR |
| `cryptocurrency` | 加密货币 | DOMAIN |
| `steam` | Steam | DOMAIN、IPCIDR |
| `tiktok` | TikTok | DOMAIN、IPCIDR |
| `youtube` | YouTube | DOMAIN |
| `twitch` | Twitch | DOMAIN |
| `emby` | Emby 流媒体 | DOMAIN |
| `netflix` | Netflix | DOMAIN、IPCIDR |
| `spotify` | Spotify | DOMAIN、IPCIDR |
| `telegram` | Telegram | DOMAIN、IPCIDR |
| `twitter` | Twitter / X | DOMAIN、IPCIDR |
| `discord` | Discord | DOMAIN |
| `meta` | Meta | DOMAIN |
| `facebook` | Facebook IP | IPCIDR |
| `paypal` | PayPal | DOMAIN |
| `stripe` | Stripe | DOMAIN |
| `geolocation-!cn` | 非 CN | DOMAIN |

## 构建与更新

```bash
# 安装依赖
bun install
# 下载 scripts/sources.ts 中的上游规则到 resources/
bun run download
# 下载固定版本的 Mihomo 到 tools/
bun run setup-tools
# 生成 rules (Mihomo 缺省自动下载)
bun run build
# 单元测试
bun test
```

## 输入输出格式

### 输入

```text
resources/<vendor>/<type>/<topic>.<ext>
resources/<vendor>/<type>/<topic>/<label>.<ext>
```

- `<type>` 决定解析方式：

  | 类型 | 解析方式 |
  | --- | --- |
  | `domain` | 每行一个 Mihomo Domain 条目（`x`、`+.x`、`.x`、`*.x` 等） |
  | `ipcidr` | 每行一个 CIDR（IPv4 / IPv6） |
  | `classical` | Clash 经典规则，提取其中的域名与 IP |

- `<ext>` 支持 `.list`、`.txt`、`.yaml`、`.yml`
- `<topic>` 既可以是单个文件，也可以是目录
- 同名 `type/topic` 会跨来源合并；`resources/custom/` 放公开自定义规则
- `vendor`、`topic`、`label` 只能使用字母、数字、`.`、`_`、`-`、`@`、`!`，且必须以字母或数字开头

### 输出

| 路径 | 内容 |
| --- | --- |
| `rules/mihomo/domain/<topic>.list` | Mihomo domain 规则集文本 |
| `rules/mihomo/domain/<topic>.mrs` | 同上，Mihomo 二进制格式 |
| `rules/mihomo/ipcidr/<topic>.list` | 纯 CIDR，IPv4 与 IPv6 混合 |
| `rules/mihomo/ipcidr/<topic>.mrs` | 同上，Mihomo 二进制格式 |
| `rules/mihomo/classical/<topic>.list` | `DOMAIN-KEYWORD`、`DOMAIN-WILDCARD`、`DOMAIN-REGEX`、`PROCESS-NAME` |

`rules/mihomo/` 会在每次构建成功后整体替换，某一类没有条目时不会生成对应文件。

## 配置

### `scripts/sources.ts`

维护 `bun run download` 使用的上游 URL：

- `vendor/type/topic` 只有一个来源时，存为 `<topic>.<ext>`；有多个来源时，全部存为 `<topic>/<label>.<ext>`，构建时合并。
- `label` 默认取 URL 路径中的文件名；`ext` 默认取 URL 路径的扩展名。路径中没有文件名或扩展名时需要显式指定。

### `scripts/topics.ts`

在自动合并之外追加排除与组合规则，按下表顺序生效：

| 常量 | 作用时机 | 匹配方式 |
| --- | --- | --- |
| `excludeFiles` | resources 解析前 | 按 `vendor/type/topic` 或 `vendor/type/topic/label` 匹配，不带扩展名 |
| `excludeEntries` | resources 合并后 | 按规范化后的类型与值精确匹配，支持 classical 与 domain 语法，没有匹配的项会输出警告 |
| `groups` | excludeEntries 后 | 用已有的 topic 合并新的 topic |
| `excludeEntries` | group 合并后 | 同上 `excludeEntries` |
| `excludeTopics` | rules 转换输出前 | 按平台跳过整个 topic（或 group）的输出 |

## 规则转换（Mihomo）

- classical 规则集中的 `DOMAIN-KEYWORD`、`DOMAIN-WILDCARD`、`DOMAIN-REGEX`、`PROCESS-NAME` 写入 `rules/mihomo/classical/<topic>.list`（只去重完全相同的条目）
- classical 规则集中的 `DOMAIN-WILDCARD,*.x` 与 Mihomo 的 `.x` 等价，将按 `.x` 写入 domain 规则集
- domain 规则集只含 `DOMAIN`、`DOMAIN-SUFFIX` 及其通配形式
- 去重范围为单个 `topic`，相同条目、被后缀覆盖的域名、相邻或包含的 CIDR 会被合并

## 开发校验

```bash
bun run fmt
bun run lint
bun run typecheck
bun test
```

## 致谢

- [@appshubcc/bett-rules](https://github.com/appshubcc/bett-rules)
- [@QuixoticHeart/rule-set](https://github.com/QuixoticHeart/rule-set)
- [@blackmatrix7/ios_rule_script](https://github.com/blackmatrix7/ios_rule_script)

## 声明

本仓库不提供任何代理或代理服务，仅用于规则整理与学习，请遵守所在地区的法律法规。
