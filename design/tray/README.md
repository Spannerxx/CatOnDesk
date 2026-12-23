# 坐姿猫咪剪影

已采用用户确认的全身坐姿剪影，朝左、回卷尾巴，不保留五官。设计母版是透明 PNG，由内置图像生成工具生成；项目原生成结果保留在生成目录，此处保存最终采用的母版。运行资源按系统托盘尺寸下采样，保留透明通道。

- Windows：16/32/48 px，深色任务栏使用同一透明度轮廓的白色版本，随系统任务栏主题更新。
- macOS：18/36/54 px，使用模板图标，黑白颜色由系统菜单栏决定。
- 两端均显式加载高分辨率表示，不依赖单张 16px 放大。
- DSH 插件图标与侧边栏同样使用 macOS 54 px 透明剪影资源；构建脚本从该文件生成自包含 SVG 和客户端图标数据，避免重复设计。侧边栏使用当前主题文字颜色。

最终生成提示词：

> Create one exquisite minimalist SYSTEM TRAY ICON: the FULL BODY SOLID SILHOUETTE of a CAT SITTING UPRIGHT, viewed in a gentle three-quarter side profile, cat facing left. Pure opaque black silhouette on an absolutely TRANSPARENT canvas. Distinct two short pointed ears, small round head, graceful continuous neck and back curve, upright chest and two tucked front paws, a wider seated haunch, a thick tail curling upward beside the body with a generous transparent gap so the tail reads clearly at 16–18 pixels. Elegant calm feline proportions, soft rounded geometry, strong balanced shape, suitable for the macOS menu bar and Windows tray. No face, no eyes, no nose, no interior detail, no fur, no whiskers, no collar, no accessories, no text, no ground, no shadow, no gradient, no outline-only drawing, no badge, no tile. The silhouette itself is entirely solid black; all surrounding pixels and the negative space between body and curled tail must be genuinely transparent. Make it a professional vector-like glyph with smooth clean edges and bold readable features, not pixel art or retro gaming. Entire sitting cat and curled tail visible without cropping; centered, occupying 80% of the square canvas height and approximately 70% width, with consistent transparent padding.
