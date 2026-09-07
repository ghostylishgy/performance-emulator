# 第二书包 · Wuhan / SmartEdu Foundation

## CURRENT STATE · 2026-09-07

武汉 V1 已扩展为小学一年级至初中九年级，18 个 upper/lower target 均有可用书包。正式“学期案头”UI 已实现，不再是等待制作的 Scaffold。SmartEdu 官方公开 JSON 在构建期刷新，运行时仅使用静态 127 条候选；无后台、登录模拟、PDF 或 Preview Reader。

新增年级的体系建议采用 unconfirmed/product-evidence；小学科学（除六上外）、初中物理/化学待家长校对。科学 physical-book/high 证据仍严格只限六年级上册，六下仍 pending。Join In 仅三至六年级；一、二年级无三年级起点英语。九年级人教英语当前上下册 slice 只有上册；不伪造下册，不把全一册转换成上下册。九年级物理教科上下册只作待确认候选，不宣称武汉已经采用。

版本恢复区按 hasCandidates 判断，与 available（已有选中书）分离；expired、override_unavailable 或无默认选择时，只要有候选就可校对。合法分享仍禁止读写接收者教材偏好，需显式设置自己的年级后校对。

Reader 不变：指定教材 → 复制同一本 SmartEdu 官方 detail URL → 外部浏览器指引；copied 不等于阅读或登录成功。新范围的手机端阅读/布局仍需真机验收。

扩容与全量测试通过后已正式切换 registry：textbook_desk 为 enabled/default/featured；love_accident 暂停，performance 保持 disabled。无开发态 fake enable。旧恋爱首页/测试/结果及分享路由均由守卫回到第二书包；容器忽略已关闭的 lastActiveProduct。

## 历史 Foundation / UI 交付说明

以下保留历史范围与验收记录；其中“六→七”“29 条”“正式 UI 尚未开始”“保持 disabled”等历史状态以 CURRENT STATE 及当前 registry 为准，不是当前 UI 开发任务。

## 产品与边界

`textbook_desk` 是「碳基故障」内的独立分包，名称只由 registry 提供。当前保持 `enabled=false / featured=false / isDefault=false`。本轮只迁移 Foundation 和最小 UI 契约，不做正式视觉。

武汉是唯一地区。目录回答“官方候选有哪些”，Wuhan Profile 回答“武汉优先哪一本”。平台存在某教材不等于武汉所有学校使用。始终以学校实际发放教材为准。

## 数据链与文件

```text
SmartEdu version index → 全部分片 → 规范化候选 / 全目录异常审计
                                     ↓ 首发切片快照 + 显式资源选择
                              Wuhan 默认覆盖验证
                                     ↓
                       catalog.generated.ts（保留可纠正候选）
                                     ↓
                本地 Wuhan Profile + 手动偏好 → ViewModel → Action
```

- `scripts/textbook-catalog-source.ts`：纯规范化、身份、去重和资源冲突报告。
- `scripts/build-textbook-catalog.ts`：唯一构建期网络入口；仅 GET 白名单公开 JSON，不读取账号凭据、不绕过鉴权、不访问私有资源。
- `scripts/data/smartedu-launch-snapshot.json`：2026-09-05 官方索引和 4 个分片的 SHA-256/总数/首发字段投影；不是第三方仓库数据。
- `scripts/data/smartedu-resource-decisions.json`：七年级英语上/下册平行资源的明确选择及理由。
- `reports/textbook-catalog-build.json`：可提交审计，含覆盖、异常、版本及预览诊断。
- `artifacts/smartedu/canonical-audit.json`：refresh 时产生的全目录规范化候选/异常，构建产物不提交、不上传。
- `pages/textbook-desk/catalog.generated.ts`：静态 29 条候选；主包不得 import。
- `pages/textbook-desk/wuhan-profile.ts`：地区决策，完全独立于资源 ID。

构建时验证默认 Wuhan 结果，运行时仍保留少量候选，并以纯本地函数应用用户纠正；不把固定推荐结果写死成唯一候选。运行时无 catalog 请求、version 请求、GitHub、Token、Cookie、登录模拟、PDF 或内嵌 Reader。生产和构建第三方仓库依赖均为零。

```powershell
npm.cmd run build:textbook                # 离线从提交快照重建
npm.cmd run validate:textbook             # 离线检测输出/审计是否过期
npm.cmd run build:textbook -- --refresh   # 显式更新官方公开源和快照，再构建
```

研究参考仅用于理解 schema：[参考实现](https://github.com/DanielHuang-ning/smartedu-textbook)。实际数据来自 [SmartEdu 官方索引](https://s-file-1.ykt.cbern.com.cn/zxx/ndrs/resources/tch_material/version/data_version.json)。没有复制其下载器或 vendor 仓库。

## 校验与身份

按 `zxxxd/zxxnj/zxxcc/zxxxk/zxxbb` 维度读取学段、年级、册次、科目、版别，不猜 tag 顺序。只接受普通六三学制、小学/初中、上下册；全一册、五四学制、特殊教育、缺失或矛盾字段进入异常报告。已知人教/统编、外研、教科版与出版社冲突会被拒绝。未标注课程标准只写 `unspecified`，不等价于“旧课标”。2022 仅来自书名的明确修订声明；年度资源 tag 不作为审定年份。

`variant.id = edition_ + SHA256([publisher, fullEditionLabel])前20位`。同一学科的偏好跨册次复用该 ID；不同出版社/主编不会合并。

`book.id = schoolSystem:grade:subject:term:variant.id:cs_curriculum`。不使用 contentId、预览资产 ID、更新时间、数组顺序或随机映射。重新发布同一教材保持身份，明确课标改变形成新身份；同时检查摘要冲突。出版社/版别正式改名须作为数据迁移审阅，不能自动认定是同一版。

相同 contentId 且规范化内容相同才合并并报告；冲突 ID 全部隔离。同一教材家族出现不同资源或课标时，无明确 decision 不生成该家族；首发发生任何未解决异常会阻止覆盖 runtime，并写 `artifacts/smartedu/blocked-build.json`。先审阅快照、decision 和生成 diff，再提交更新。

目录的 3 处 Public Preview 坐标冲突只报告并禁用坐标，不删除可用的官方详情元数据。preview 缺失也不影响 V1。预览坐标/版本只保存在构建快照和报告，不进入运行包；从未下载或展示预览页。

## 武汉覆盖与有效期

维持原有六年级→七年级首发范围，补齐七年级下册及六年级道法/科学候选；其他年级 target/升学结构保留，诚实显示暂无数据。本轮不推断八九年级或全国学校用书。

- 六年级上下册：语文/道法统编，数学人教，英语外研社刘兆义主编 Join In（三年级起点）。前三者依据用户提供的武汉核心事实，英语依据用户六年级实体书核对。
- 科学：2026-09-05，武汉六年级在用实体科学教材经学生本人确认出版社为教育科学出版社，与 SmartEdu 教科版上册候选一致。上册现为高置信地区建议；下册未经实体教材独立核验，继续 pending。不扩大到其他年级、地区或学年。
- 七年级上下册：语文/道法/历史统编，数学/英语/地理/生物人教；依据产品给定的核心事实，不声称逐校核验。
- Profile 有效期为 2026-09-01 至 2027-08-31（本轮明确采用的学年假设）。到期停止自动推荐并标记 expired；用户明确选择仍优先。
- 年度重复的七年级英语：上册选官方标注 2026年度资源，下册选当前可见 2025年度资源，均明确标注 2022课标。这是资源选择，不是学校采用证明。

## Storage / share / Action

保留原 key `assessment-lab:preference:textbook-desk:v1`，载荷升级 `schemaVersion: 2`，避免遗留数据不可见。`selectedVariants[grade:subject] = variant.id` 替换 English-only 字段。

V1 不可靠地映射到 SmartEdu，采用 fail-closed reset：返回 version-mismatch、不修改旧字节、回到显式年级设置；用户确认后才写 V2。未知未来 schema 同样拒绝；损坏/非法键/非法版本拒绝；保存失败返回 null/false，页面和旧偏好保持不变。未知但格式合法的历史 variant 不静默切换到地区推荐，而呈现 override_unavailable。

合法分享先解析，再决定是否读 Storage。分享落地不读、不迁移、不写接收者教材偏好；关闭候选选择，只有显式年级设置可以开始本地书包。mode/target 白名单、Academic Phase、progression、Analytics 保持原语义，分享文案移除人教限定。

页面只调用 `ui/actions.ts`，不直接 import storage。ViewModel 只携带显示字段与语义 Action，不携带 URL/contentId/provider/预览规则。候选和选中教材分离；科学上册进入武汉建议，下册 pending 可见但不伪装推荐。

## Reader 实际行为

默认同书 SmartEdu 官方详情 deep link，严格匹配 host/path/固定 query 和 contentId。不去首页，不附加任意参数。微信 V1 保留合法已有的剪贴板能力：点击“前往国家平台阅读”复制链接，提示粘贴至外部浏览器；无法从原生小程序自动启动任意外部网页。成功复制只报告 copied，不声称已打开或登录成功。

首次国家平台登录可能需要，登录回同书尚待真机验收；若没有回到教材，重开同一链接。外部失败无法被本地自动观察，骨架提供用户报告入口、重试同一 URL、复制、返回书包。无“教材不存在”误导，无 403/WAF/Referer 等用户术语。

本次移除 PEP Direct 数据：旧 PEP ID 与 SmartEdu 资源没有可靠逐册/课标映射，保留会增加错书风险。没有跨 provider 自动回退；fallback 就是同一本 SmartEdu detail 的重试/复制。Public Preview 生产禁用。

## 验证

`npm run typecheck`、`npm run validate:config`、`npm run validate:textbook`、`npm test`、`git diff --check`。
现有测试文件覆盖 URL 白名单、真实 schema、身份稳定、资源冲突、pending/有效期/人工覆盖、V1 reset/损坏/未来版本/写入失败、分享隔离、分包体积和 Zero Backend。`.gitattributes` 固定审计/生成文件 LF，确保 Windows/CI 离线复建一致。微信最终上传包体积和真实页面导航仍须开发者工具/手机验收。
