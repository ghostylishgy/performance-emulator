# 碳基故障 · 第二书包产品边界

## CURRENT STATE · 2026-09-07

武汉 V1 已扩展为小学一年级至初中九年级，18 个 upper/lower target 均有可用书包。正式“学期案头”UI 已实现，不再是等待制作的 Scaffold。SmartEdu 官方公开 JSON 在构建期刷新，运行时仅使用静态 127 条候选；无后台、登录模拟、PDF 或 Preview Reader。

新增年级的体系建议采用 unconfirmed/product-evidence；小学科学（除六上外）、初中物理/化学待家长校对。科学 physical-book/high 证据仍严格只限六年级上册，六下仍 pending。Join In 仅三至六年级；一、二年级无三年级起点英语。九年级人教英语当前上下册 slice 只有上册；不伪造下册，不把全一册转换成上下册。九年级物理教科上下册只作待确认候选，不宣称武汉已经采用。

版本恢复区按 hasCandidates 判断，与 available（已有选中书）分离；expired、override_unavailable 或无默认选择时，只要有候选就可校对。合法分享仍禁止读写接收者教材偏好，需显式设置自己的年级后校对。

Reader 不变：指定教材 → 复制同一本 SmartEdu 官方 detail URL → 外部浏览器指引；copied 不等于阅读或登录成功。新范围的手机端阅读/布局仍需真机验收。

扩容与全量测试通过后已正式切换 registry：textbook_desk 为 enabled/default/featured；love_accident 暂停，performance 保持 disabled。无开发态 fake enable。旧恋爱首页/测试/结果及分享路由均由守卫回到第二书包；容器忽略已关闭的 lastActiveProduct。

## 历史 Foundation / UI 交付说明

以下保留历史范围与验收记录；其中“六→七”“29 条”“正式 UI 尚未开始”“保持 disabled”等历史状态以 CURRENT STATE 及当前 registry 为准，不是当前 UI 开发任务。

稳定 ProductId 为 `textbook_desk`，公开名称由 registry 提供。产品帮武汉家长按当前年级、学期和当地教材版本提前整理同一本教材的官方入口，减少搜索、选择出版社和版本的重复操作。不是下载器或教育资源平台。

Wuhan-first 是有意边界：无全国地区库、定位、学校数据库。SmartEdu 作为统一构建期主目录，Wuhan Profile 独立表达地区建议和证据，用户手动确认学校版本优先。小学英语采用外研社 Join In（刘兆义，三年级起点），不得默认 PEP/精通。2026-09-05 已核验武汉六年级当前科学实体教材为教育科学出版社，上册采用 SmartEdu 教科版候选；下册继续 pending。

首发数据沿用六年级→七年级范围：六年级上下册的语文/数学/英语/道法与科学候选，以及七年级上下册 7 个核心学科，共 29 条静态候选。其他年级结构保留，不假装已覆盖。默认书包六年级上册 5 本、下册 4 本（下册科学待独立核验），七年级每册 7 本；可用性随 profile 有效期和个人选择改变。

Native WeChat / Local-first / Zero Backend / Zero CloudBase；无产品账号、后端、支付、AI、PDF、整本 Reader、封面或全国化。运行时不访问 SmartEdu API，也不依赖第三方仓库。构建仅获取官方公开 JSON，禁止登录模拟、凭据、绕过防护或私有 PDF API。

阅读默认指向 SmartEdu 同一本教材 detail；通过微信剪贴板复制后外部浏览器打开。国家平台首次可能要求登录，回同书需要真机验收。复制成功不等于已打开。失败可重试/复制同书链接/返回书包，不能让用户重新找书。PEP Direct 不再是首发数据；Public Preview 只保留构建期诊断，生产禁用。

时间只改变推荐权重，不改变保存的当前年级。合法分享是临时视图，不读写接收者教材偏好。只收集匿名闭合 Analytics 字段，无姓名、学校、班级或剪贴板正文。目录来源核验与地区采用证据必须分开显示，不暗示官方合作/授权或全武汉学校统一版本。

产品仍保持 `enabled=false / featured=false / isDefault=false`。科学上册实体书核验及 SmartEdu 真机同书链接/登录返回检查已完成；发布前仍需正式 UI、微信类目/审核/Analytics/上传包体验验收。细节见 `textbook-product-architecture.md` 与 `textbook-ui-handoff.md`。
