<div align="center">

<img src="public/mark.svg" width="96" alt="">

# 星笺记账

离线可用的个人记账网页应用。没有广告，不用注册，账单只存在你自己的设备里。

[![介绍视频](docs/media/intro.webp)](docs/media/intro.mp4)

点画面看完整无声视频

</div>

## 能做什么

- **快速记账**：常用项目放在首页，点一下填金额。固定金额的项目一点就记好。
- **单手操作**：手机上用自带数字键，金额、按键和保存都在屏幕底部。
- **看清去向**：圆环图、趋势图、分类排行，按周、月、年切换，点图表直达流水。
- **月度预算**：用到八成时提示，超出后显示超支金额。
- **离线可用**：首次打开后断网也能用，可添加到手机主屏幕。
- **数据自主**：随时导出 JSON 备份和 CSV 明细，本机自动保留恢复点。
- **两套主题**：GPT 深色是星空、银龙和龙娘，Claude 浅色是书房、暖阳和文学少女。插画可以关闭。

## 本地运行

需要 Node.js 22.23 或更新版本。

```sh
npm ci
npm run dev
```

- `/?demo=1` 打开示例账本，数据是虚构的，刷新后重置。
- `/?preview=1` 在电脑上用手机外框预览。

## 装到手机

需要一个 HTTPS 网址。局域网 http 地址无法保存账单，也不能离线。

1. 运行 `npm run build`，得到 `dist` 文件夹。
2. 把 `dist` 放到任意静态托管，例如 Cloudflare Pages。
3. iPhone 用 Safari 打开网址，点分享、添加到主屏幕。安卓用 Chrome 打开，选安装应用。
4. 从主屏幕图标打开后再开始记账。Safari 与主屏幕的数据不互通。

更新时发布到同一个网址。换了网址就是另一个空账本。

## 数据与隐私

账单保存在浏览器的 IndexedDB 里，应用没有服务器，也没有统计代码。清除网站数据或删除主屏幕图标可能会丢失账单，请定期导出 JSON 备份。导出文件是明文，请妥善保管。

## 开发

技术栈为 Preact、TypeScript、Vite、IndexedDB。金额以整数分计算。

```sh
npx playwright install chromium webkit
npm run check
```

`npm run check` 依次运行单元测试、构建和浏览器测试。代码里的 `yuelian` 和 `yl-` 是早期存储键名，改动会让旧数据失联。

## 鸣谢

**角色与画面**

- [ZipZipPipe（胖次狐）](https://www.pixiv.net/artworks/148186519)：AI 娘系列角色形象
- [ai-girls-atlas](https://github.com/HABAI182/ai-girls-atlas)：AI 娘形象与来源索引
- [Lumen](https://civitai.com/models/3089099)，作者 bag3l：Krea 2 画风 LoRA
- [Krea 2](https://www.krea.ai)：作画底模

**应用**

- [Preact](https://github.com/preactjs/preact) · [Vite](https://github.com/vitejs/vite) · [TypeScript](https://github.com/microsoft/TypeScript)
- [idb](https://github.com/jakearchibald/idb) · [Lucide](https://github.com/lucide-icons/lucide) · [Papa Parse](https://github.com/mholt/PapaParse)
- [Playwright](https://github.com/microsoft/playwright) · [tsx](https://github.com/privatenumber/tsx) · [resvg-js](https://github.com/thx/resvg-js)

**介绍视频**

- [three.js](https://github.com/mrdoob/three.js) · [Depth Anything V2](https://github.com/DepthAnything/Depth-Anything-V2) · [GPT-SoVITS](https://github.com/RVC-Boss/GPT-SoVITS) · [FFmpeg](https://ffmpeg.org)
- 配乐：しゃろう「10℃」

## 许可

代码使用 [MIT](LICENSE) 许可。角色插画与介绍视频不在此列，须署名且不可商用，详见 [ARTWORK.md](ARTWORK.md)。
