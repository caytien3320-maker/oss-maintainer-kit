# OSS Maintainer Kit

Turn a public GitHub repository into a dated Markdown maintenance report. Each count links back to GitHub, so a reader can check the evidence. Add a separate account of your own work in the Chinese-language browser interface, or export raw JSON from the command line.

开源维护记录工具。输入一个公开 GitHub 仓库，查看近 90 天合并的 PR、已关闭的问题、最新提交和发布记录，再用一条公开链接说明自己负责的具体工作。浏览器和命令行共用同一套查询与报告逻辑。

## Quick start · 快速开始

**Browser** — Download the repository as a ZIP, extract it and open `index.html` in a modern browser. Keep the other files alongside it. No build, account or token is required.

1. 点击「试用离线示例」查看虚构数据，示例不能导出。查询真实项目时输入 `owner/repo` 或公开仓库的完整 HTTPS 链接。
2. 点击「读取仓库」。先核对仓库总量，再按实际情况填写你的职责和一条相关的 PR、Issue、提交或正式版链接。
3. 如需英文报告，请用英文填写个人说明和计划。工具保留原文，不会自动翻译或补写经历。
4. 点击「下载 .md」或「复制」。切换仓库前先导出，输入内容不会持久保存。

If opening a local file is restricted on your device, run the following command from the extracted project folder and visit [localhost](http://127.0.0.1:8080/).

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

**Command line** — Use Node.js 20 or later. The CLI can inspect a public project without claiming any personal relationship to it. This example reads the GitHub Hello World sample.

```sh
node cli.js octocat/Hello-World > report.md
node cli.js octocat/Hello-World --json > report.json
node cli.js --help
```

Exit codes are 0 for a completed report (possibly with warnings), 1 for a failed lookup and 2 for invalid command usage. For automated use, check `warnings` and null fields in the JSON before acting on counts.

## Interpreting a report

| Field | Meaning | GitHub source |
| --- | --- | --- |
| Stars and forks | Counts at the time of inspection | [Repository metadata](https://docs.github.com/en/rest/repos/repos#get-a-repository) |
| Merged PRs | Repository-wide PRs merged in the rolling 90-day UTC window | [Issue and pull request search](https://docs.github.com/en/search-github/searching-on-github/searching-issues-and-pull-requests) |
| Closed issues | Currently closed issues with a close date in that window, excluding PRs | Same search with the issue filter |
| Latest commit | Committer date at the tip of the default branch | [Commit list](https://docs.github.com/en/rest/commits/commits#list-commits) |
| Latest release | The latest release returned by GitHub, with its publication time | [Latest release](https://docs.github.com/en/rest/releases/releases#get-the-latest-release) |
| README and license | README availability and the SPDX identifier detected by GitHub | [README](https://docs.github.com/en/rest/repos/contents#get-a-repository-readme) and repository metadata |

Each lookup makes up to six unauthenticated GET requests to the [GitHub REST API](https://docs.github.com/en/rest). Search results depend on the GitHub index and can change over time. An unavailable count is left unknown, never silently converted to zero. A missing release or license identifier does not rule out tags, releases elsewhere or a custom license.

Unauthenticated lookups share GitHub’s public hourly quota. If a report says the request was rate-limited, wait until the reset time in the error and try again. Checking several repositories in a row can use up that quota.

未登录查询共用 GitHub 的公开额度。若提示请求被限制，请等到错误里给出的时间后再试。连续查看多个仓库时，更容易用完这一额度。

### Using the report for maintainership applications

Start with one record a reviewer can open. Describe the decision you made, the change you shipped or the issue you resolved. Keep a future task separate from completed work. The supporting link is checked for repository and URL format only. Verify authorship and permissions yourself.

The [Codex for Open Source application](https://openai.com/form/codex-for-oss/) and its [program terms](https://learn.chatgpt.com/docs/codex-for-oss-terms) are authoritative. This independent project has no affiliation with GitHub or OpenAI. It cannot verify your maintainer status, score eligibility, submit a form or guarantee acceptance.

## Privacy

Repository lookup sends the project name and time filters to GitHub. The local form does not send your statement, planned task or evidence link to a server. Your exported report may include all of them. Review it before sharing. Never enter credentials or confidential project information.

## Development

Run the offline tests with Node.js 20+ from this directory.

```sh
node --test
```

Fixtures cover URL validation, empty repositories, incomplete API responses, rate limits, dated search links, Markdown export and cross-project state changes. GitHub Actions runs the same `node --test` command on Node.js 20 and 24. See [CONTRIBUTING.md](CONTRIBUTING.md) for changes and [SECURITY.md](SECURITY.md) for private reporting.

## License

[MIT](LICENSE)
