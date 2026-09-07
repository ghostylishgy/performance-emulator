# SECOND BACKPACK UI IMPLEMENTATION HANDOFF

## CURRENT STATE · 2026-09-07

武汉 V1 已扩展为小学一年级至初中九年级，18 个 upper/lower target 均有可用书包。正式“学期案头”UI 已实现，不再是等待制作的 Scaffold。SmartEdu 官方公开 JSON 在构建期刷新，运行时仅使用静态 127 条候选；无后台、登录模拟、PDF 或 Preview Reader。

新增年级的体系建议采用 unconfirmed/product-evidence；小学科学（除六上外）、初中物理/化学待家长校对。科学 physical-book/high 证据仍严格只限六年级上册，六下仍 pending。Join In 仅三至六年级；一、二年级无三年级起点英语。九年级人教英语当前上下册 slice 只有上册；不伪造下册，不把全一册转换成上下册。九年级物理教科上下册只作待确认候选，不宣称武汉已经采用。

版本恢复区按 hasCandidates 判断，与 available（已有选中书）分离；expired、override_unavailable 或无默认选择时，只要有候选就可校对。合法分享仍禁止读写接收者教材偏好，需显式设置自己的年级后校对。

Reader 不变：指定教材 → 复制同一本 SmartEdu 官方 detail URL → 外部浏览器指引；copied 不等于阅读或登录成功。新范围的手机端阅读/布局仍需真机验收。

扩容与全量测试通过后已正式切换 registry：textbook_desk 为 enabled/default/featured；love_accident 暂停，performance 保持 disabled。无开发态 fake enable。旧恋爱首页/测试/结果及分享路由均由守卫回到第二书包；容器忽略已关闭的 lastActiveProduct。

## 历史 Foundation / UI 交付说明

以下保留历史范围与验收记录；其中“六→七”“29 条”“正式 UI 尚未开始”“保持 disabled”等历史状态以 CURRENT STATE 及当前 registry 为准，不是当前 UI 开发任务。

## 当前交付

产品名称从 registry 的 `textbook_desk.title` 读取；仍为 `enabled=false / featured=false / isDefault=false`。Wuhan-first + SmartEdu-master Foundation 已替换旧 PEP-only 模型，正式 UI 尚未开始。仅做本分包 UI，不改其他产品或默认路由。

## 可编辑 / 禁止

可编辑：`miniprogram/pages/textbook-desk/index.wxml`、`index.wxss`、`components/**`、`styles/tokens.wxss`；`index.ts` 仅 UI 显隐和现有 Action 事件协调；`tests/unit/textbook-ui-*.test.ts` 的 UI 验收。

禁止改动：全局 `app.wxss`、registry 启用状态、其他产品；本分包 `types/targets/catalog/catalog.generated/wuhan-profile/smartedu-url/storage/share/analytics/official-reader/view-state/progression/academic-phase`；`ui/state-adapter.ts`、`ui/actions.ts`；构建脚本、快照和资源决策。契约不足时提交具体架构变更需求，不把逻辑搬到页面。

## 页面与教材集 ViewModel

`loadTextbookPage(route, now)` 返回 `{preference, viewModel}`，在 Action 内完成分享优先和 Storage 读取。页面不能 import storage。

`resolveTextbookPageState(route, preference, now)` 返回 `TextbookDeskViewModel`：

- `productName`、`screen: first_setup | semester_desk`、`user.hasHomeGrade/homeGrade`。
- `academicPhase`、`seasonalLabel`、`gradeOptions`。
- `current/nextTerm/nextGrade` 与已排序 `layout.hero/secondary/history`。
- `share.kind: normal | current_share | preview_share`、source/mode/target/showPreviewSocialHint。

`TextbookBookSetViewModel` 保持 key/kind/mode/target/title/relationLabel/available/bookCount/priority。`books` 现在只包含实际选中的教材行；`subjectGroups` 保留全部可纠正候选、状态和选中 ID。不能把候选数当作书包教材数。

教材行 `TextbookRowViewModel`：

- `id/title/subject/variantId`。
- `publisherLabel/editionLabel/sourceLabel/regionSuggestionState`。
- `readerAction: {kind: copy_official_url, bookId, label}`。
- `mayRequireLogin: true`、`requiresExternalBrowser: true`。

行中没有 URL/contentId/provider 解析规则。`regionSuggestionState=alternative` 的候选不能显示成武汉推荐。

学科组 `TextbookSubjectGroupViewModel`：`subject/label/state/statusLabel/selectedBookId/books/canSelectVariant`。
状态含 `suggested/pending/unavailable/unconfigured/expired/user_selected/override_unavailable`。展示已提供的 statusLabel，UI 不解析 profile。

## Actions

- `loadTextbookPage`、`resolveTextbookPageState`：入口加载与纯视图派生。
- `setTextbookHomeGrade(value, current)`：显式设置年级，保存成功才返回新偏好。
- `selectTextbookVariant(grade, subject, variantId, current)`：通用手动版本纠正，只有真实目录候选可以保存；失败返回 null。
- `openTextbookBookSet(set, vm)`：真实打开教材集后上报。
- `openTextbookReader(bookId, set, vm)`：复制该本官方入口，返回阅读状态。
- `copyTextbookOfficialUrl(bookId, set, vm)`：同书剪贴板操作，返回 boolean；从静态目录重新解析，不信任外部 URL 或被修改的 VM。
- `textbookReaderState(ready | copied | failure)`：返回 message 和可用 actions。
- `shareTextbookBookSet`、`defaultTextbookSharePayload`：分享与 Analytics。
- `recordTextbookOfflineInterest`：闭合匿名原因枚举。

禁止页面/组件直接调用剪贴板、Storage、裸 Analytics，禁止拼 URL/query、解析 provider/月份、计算 nextGrade。原年级、学期和分享语义不变。

## 武汉与版本纠正

首发覆盖六年级上下册和七年级上下册；其他年级不能造书。六年级默认为语文/道法统编、数学人教、英语外研社 Join In（刘兆义，三年级起点）。七年级 7 个核心科目采用人教/统编建议，不声称逐校统一。

六年级科学上册已于 2026-09-05 经武汉在用实体教材核验：教育科学出版社 / 教科版，与 SmartEdu 上册候选一致，现作为武汉默认建议进入书包。本次未独立核验下册，下册继续 pending；不推广至其他年级、地区或学年。用户明确选择仍高于地区建议。

偏好为 schemaVersion 2，`selectedVariants[grade:subject]` 跨上下册记忆。手动选择高于武汉推荐，缺失时显示 override_unavailable，不静默替换。V1 旧值显式 fail-closed reset，用户重新设置前不重写原值。合法分享不读取或修改接收者教材偏好，并关闭版本选择。

Profile 有效期为 2026-09-01 至 2027-08-31；到期状态由 adapter 提供，UI 不自行延长。科学上下册的核验状态已分开，UI 只消费当前学科组状态。

## 阅读、登录与失败

按钮文案“前往国家平台阅读”。V1 的实际原生能力是复制指定教材官方 detail URL，再引导外部浏览器粘贴打开；不伪装直接拉起网页，不使用 web-view。首次可能需要国家平台登录，登录回同书待真机确认；若没回到教材，重新打开同一链接。

成功复制状态为 copied，不等于阅读成功。失败可来自复制失败，也可由用户报告外部入口未打开；提供 retry、copy_official_url、return_to_backpack，对应最小页面事件 `onReaderRetry/onReaderFailed/onReturnToBackpack`。不得显示“教材不存在”或技术报错。

PEP Direct 本轮移除，没有逐册可靠映射就不保留旧链接。重试/复制始终使用同一本 SmartEdu detail，不跳到平台首页。Public Preview 仅在构建期快照/报告保存诊断，生产禁止内嵌、取图、PDF 或整本 Reader。

## 现有骨架与样式

保留 semester-header、grade-picker、textbook-row、book-set-summary、share-landing-hint 和通用 scaffold-sheet。book-set-summary 新增 `selectvariant` 事件，传 target/subject/variantId。textbook-row 的 `copy` 事件仍传 bookId；父组件补 target。已有骨架可保存版本和展示阅读状态，不代表正式视觉定稿。

Token 仅在 `.textbook-desk, :host` 定义 `--td-*`。组件 `styleIsolation: isolated`，无真实教材封面、页图或目录。

## 验收

运行 typecheck、validate:config、validate:textbook、全量 tests、git diff --check；现有 foundation 测试检查主包/分包体积与零后端。UI 必测：科学上册建议/下册 pending/个人覆盖、Join In/人工更换、写入失败、过期/缺失版本、六升七、上下册、分享隔离、复制失败/重试/返回、小屏和长标签。

仅人工门：正式发布前视觉、微信审核/类目/Analytics 和实际上传包检查。SmartEdu 真机打开、首次登录后回同书及登录状态保留已由现实真机验证。完成正式 UI 后交回 Codex 验收，不能自行开启产品。

容器历史属于独立基础设施：本页 onShow 在 ready 后调用 `rememberActiveProduct`，只写容器 productId，不修改分享接收者教材偏好。UI 改版必须保留这个展示后记录入口；不可把它搬到 guard/onLoad/reLaunch 之前。
