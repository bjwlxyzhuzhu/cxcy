# auto Ontology 在本平台中的实现与独立部署说明

## 一、平台内已实现（无需另装任何服务）
参考 NVIDIA Auto Ontology（https://github.com/NVIDIA/auto-ontology ，Apache-2.0）的方法论，在“我的团队 → FDE 真实项目”里按四步走：

| 步骤 | 平台里的做法 | 入口 |
|---|---|---|
| ① 起草 Discover | AI 从访谈、问卷、资料中自动抽取赛道、HMW、证据、决策等对象与关系（原话须能在资料中查到） | 项目本体页“上传资料 → AI 自动建本体” |
| ② 认证 Certify | 团队逐条核对 AI 起草的对象，认证或驳回；未认证的只算草稿 | 项目本体页 |
| ③ 验证 Validate | 用需求方 / 用户真会问的问题检验本体：拆出关键词，看每个词能否在本体里找到对象，给出覆盖率与“能回答 / 还答不上”（思路同 Auto Ontology 的 check_answerable） | 我的团队 → FDE 真实项目 → 本体验证 |
| ④ 沉淀 Learn | 答不上的关键词就是缺口：补对象、补证据，再认证；每次检验留档 | 同上（检验记录） |

说明：平台内的验证是规则匹配，只做提示，不调用模型、不打分；本平台**没有复制** Auto Ontology 的代码，只借鉴其流程。

## 二、如需独立部署 NVIDIA Auto Ontology（可选）
它是一整套服务（Docker Compose：Postgres、Python 后端、3 个网页服务），主要用于数据库问答（text-to-SQL）。在**另一台装有 Docker 的服务器**上部署：

1. 准备：Docker（含 Compose v2）、uv；在 build.nvidia.com 申请 API Key（属于第三方云服务，按学校规定评估后使用）。
2. 获取代码并配置：
   ```
   git clone https://github.com/NVIDIA/auto-ontology.git && cd auto-ontology
   cp .env.example .env    # 按其 README 填写密钥与各项密码，全部换成新密码
   ```
3. **端口避让**：它默认占用 3000（网页）、3001、3002、5050；本平台默认 3000，请在它的 compose 文件里把网页端口改成其他端口（如 3300），或部署在不同服务器。
4. 按其 README 启动：`docker compose up -d --build`，在“Settings → Semantic Compilation”开启语义编译。
5. 在本平台里通过链接引用即可；平台不直接调用它的接口、不向它传送学生数据。
