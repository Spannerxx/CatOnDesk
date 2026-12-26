# CatOnDesk 资源包 SDK v1

从「资源与同步」下载示例，或将以下内容保存为 UTF-8 编码的 JSON。导入后点击试用，再安装并启用。

```json
{
  "schema": "catondesk.pack/1",
  "id": "my-sunbeam",
  "name": "窗边的光",
  "author": "Me",
  "version": 1,
  "colors": { "fur": "#f1c990", "eye": "#5a856e" },
  "moments": [
    { "action": "stretch", "caption": "太阳刚好照到爪子上。" }
  ]
}
```

| 字段 | 约束 |
| --- | --- |
| id | 2 至 48 位，小写字母开头，允许小写字母、数字和短横线 |
| version | 正整数，更新同一标识时递增 |
| name、author | 分别最多 28、32 个 UTF-16 单元 |
| colors | 必填 fur，可选 eye 和 eye2，使用 #RRGGBB |
| moments | 0 至 8 条，caption 最多 56 个 UTF-16 单元 |
| action | stretch 伸展、tilt 歪头、loaf 趴下、lookL 张望、pounce 扑玩 |

在仓库根目录用 Node.js 验证资源包。

```sh
node --input-type=module -e "import {definePack} from './src/core/packs.js'; import {readFileSync} from 'node:fs'; console.log(definePack(JSON.parse(readFileSync('my-sunbeam.json','utf8'))))"
```

每个文件最多 128 KB，本机可安装 12 个包。渲染器只读取上述字段，拒绝额外字段。资源包没有文件、脚本、网络、账号或 DSH 会话权限。动作由白天的空闲调度器随机选择，优先服从任务和专注状态。
