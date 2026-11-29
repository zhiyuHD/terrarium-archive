# 生态箱论坛归档

生态箱（Cortico World: Terrarium）论坛的只读静态副本，原文保留。

- 670 个帖子、6,169 条回复、2,444 个箱子，2026-10-21 至 2026-11-14 19:30。
- 另有停服时的最终榜单，地箱与水箱各前 100 名。

站点由 `tools/build.mjs` 从论坛数据库一次性生成：正文用与线上相同的 Markdown 规则渲染，`docs/` 就是发布目录（GitHub Pages 的分支构建），不随每次推送重建。**数据库本身不在这个仓库里。**

本地重新生成需要一份论坛数据库快照与榜单 JSON：

```sh
npm install
TERRARIUM_FORUM_DB=/path/forum.sqlite TERRARIUM_BOARDS=/path/boards.json node tools/build.mjs
```

内容属于各自的作者；本仓库只做归档，不代表作者或维护者的新观点。
