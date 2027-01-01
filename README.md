Kity Minder
==========

## 简介

KityMinder 是百度 FEX 团队的 f-cube 小组（原 UEditor 小组）的又一力作。作为一款在线的脑图编辑工具，它有着不亚于 native 脑图工具的交互体验。同时，它充分发挥了 Web 云存储的优势，可以直接将编辑中的脑图同步到云端。此外，借由独创的 “云盘分享”功能，用户可以一键将当前编辑的脑图直接生成在线链接共享给其他用户，实现无缝沟通。

![KityMinder](snap.png "KityMinder 界面")

KityMinder 基于 SVG 技术实现，支持绝大多数的主流浏览器，包括：

1. Chrome
2. Firefox
3. Safari
4. Internet Explorer 10 或以上

## 纯前端部署版

本仓库已改造为**纯前端**版本：无任何后端语言（PHP 等）、无需百度网盘登录。

* 脑图数据保存在浏览器本地存储（IndexedDB）中，路径结构保持 `/apps/kityminder/...`；
* `index.html` 为文件管理页：新建脑图、新建文件夹、导入、重命名、删除（移入回收站）、下载；
* `edit.html` 为编辑页，可通过 `edit.html?file=/apps/kityminder/xxx.km` 直接打开指定文件；
* 「导出到本地」等下载功能使用纯前端 Blob 下载，不再依赖 `download.php`；
* 分享（share.php / viewshare / m-share）相关后端与页面已移除。

### 部署

整个目录是纯静态资源，使用任意静态文件服务器即可，例如：

```bash
cd kityminder
python -m http.server 8080
# 或
npx http-server -p 8080
```

然后访问 `http://localhost:8080/index.html`。

> 注意：脑图数据保存在浏览器 IndexedDB 中，按域名隔离。清除浏览器数据会删除保存的脑图，请定期「导出到本地」备份。

## 二次开发

### 依赖

* `lib/bower/codemirror` - 备注窗口使用的代码编辑器
* `lib/fio` - 前端 IO 操作中间件（`lib/local-fs.js` 提供本地 IndexedDB provider）
* `lib/fui` - 基础 UI 组件库
* `lib/kity` - 前端 SVG 库
* `lib/marked` - Markdown 渲染支持
* `lib/exporter.js` - 纯前端 XMind / FreeMind 导出（`lib/svg-polyfill.js` 为现代浏览器 SVG 兼容补丁）

### 依赖

百度脑图依赖列表如下。

* `lib/bower/codemirror` - 备注窗口使用的代码编辑器
* `lib/fio` - 前端 IO 操作中间件
* `lib/fui` - 基础 UI 组件库
* `lib/kity` - 前端 SVG 库
* `lib/marked` - Markdown 渲染支持

```bash
git clone https://github.com/fex-team/kityminder.git
```

### 安装

要在本地运行，需要先安装开发工具：[git](http://git-scm.com)、[node](http://nodejs.org/)

建议 `fork` 本仓库后进行二次开发。`fork` 操作完成后，会在您的 github 账户下创建一个 kityminder 的副本。接下来可以克隆到本地。

```bash
cd {YOUR_WORKING_DIRECTORY}
git clone https://github.com/{YOUR_GITHUB_USERNAME}/kityminder.git
```

代码克隆完成，需要初始化子模块。

```bash
git submodule init
git submodule update
```

开发状态下直接用静态服务器访问源码目录即可（`import.js` 会自动按页加载脚本）。
样式修改后需要重新编译 LESS（`ui/theme/default/css/` 下执行 `lessc import.less default.all.css`）；
需要压缩合并产物时再执行 `grunt` 构建 `dist` 目录。

## 联系我们

问题和建议反馈：[Github Issues](https://github.com/fex-team/kityminder/issues/new)
邮件组: kity@baidu.com
QQ 讨论群: 374918234
