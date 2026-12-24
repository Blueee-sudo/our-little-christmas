# Our Little Christmas

一棵可以挂上你自己照片的 3D 圣诞树，送给朋友的网页圣诞礼物。

An interactive 3D Christmas tree that holds your own photos. Built with React, Three.js and Vite.

![圣诞树画面](docs/tree.png)

仓库里不含任何真实照片和音乐，默认显示原创插画占位。

## 有什么

- 点开信封，粒子圣诞树慢慢亮起；可切换圣诞树、星河、相聚三种场景，以及经典和粉色两种主题
- 照片挂在树上，点一下直接看背面的文字和地点，再点翻回正面
- 自动播放的回忆相册、随机祝福卡（可存成图片）、烟花、一封信
- 朋友免登录留言（部署在 Cloudflare Pages 时可用）
- 可选的手势控制，画面只在本机处理
- 适配电脑和手机

## 运行

需要 Node.js 24 或更新版本。

```bash
npm install
npm run dev
```

打开 http://127.0.0.1:5173 。

想用手势控制，再运行一次 `npm run setup:gestures`，它会下载 MediaPipe 的官方手势模型（约 8 MB）。

## 换成你自己的内容

| 内容 | 位置 |
| --- | --- |
| 照片 | 放进 `public/photos/`，支持 jpg、png、webp，会自动压缩并去掉拍摄信息，原图不改动 |
| 照片背面的文字和地点 | 放好照片后会自动生成 `照片背面文字.txt`，在里面填写 |
| 音乐 | 有权使用的音频存为 `public/audio/christmas.m4a` |
| 信 | `src/data/letter.ts` |
| 祝福语 | `src/data/wishes.ts` |
| 粒子数量、配色、播放速度 | `src/config/sceneConfig.ts` |
| 落款 | 在 `src/`、`index.html` 和 `public/share.svg` 里搜索 `Lan` |

照片、背面文字和音乐都已写进 `.gitignore`，默认不会被提交。

## 部署到 Cloudflare Pages

1. 运行 `npm run share`，得到 `分享/网站` 文件夹（Windows 上还会生成 zip）。
2. 在 Cloudflare 的 Workers & Pages 里新建 Pages 项目，把它拖进去上传。
3. 需要留言功能时，新建一个 D1 数据库，以 `DB` 为名绑定到项目；再添加名为 `ADMIN_KEY` 的 Secret（至少 12 位），然后重新上传一次。

删除留言：打开 `你的网址/#manage`，点“留言”，输入 `ADMIN_KEY`。

部署后，拿到网址的人都能看到照片。网站设置了不让搜索引擎收录，但这不等于保密。

## 测试

```bash
npm test
```

## 许可

代码使用 [MIT](LICENSE) 许可。字体、图标和 Three.js 的许可见 [licenses](licenses)；其他依赖（包括 GSAP 和 MediaPipe）遵循各自的许可。
