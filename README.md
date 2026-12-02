# 收支记账小应用

手机上随手记账的小工具，记收入支出、看月度汇总，数据只存在本机浏览器。

## 功能

- 记一笔 / 改一笔 / 删一笔（收入、支出）
- 月度汇总：总收入、总支出、结余
- 按月切换查看
- 本月支出分类统计
- 数据保存在浏览器 localStorage，刷新不丢

## 快速开始

- 方式一：双击打开 index.html 即可用
- 方式二：npx serve . 后访问 http://localhost:3000

## 使用方法

1. 顶部切换月份，默认本月
2. 在“记一笔”表单选支出/收入、输金额、选分类、点保存
3. 点一条账单可改，点删除可删
4. 分类统计自动算本月各分类占比

## 技术说明

- 单页应用，原生 HTML + CSS + JS，无框架、无构建、无依赖
- 零后端，零外部网络请求，离线可用
- 数据存在浏览器 localStorage（key: income-expense-tracker/v1）

## 数据说明

- 数据只存在本机浏览器；清除浏览器数据或换手机会丢失，请自行留底

## 目录结构

- index.html / styles.css / app.js / README.md（应用本体）
- SPEC.md / DESIGN.md（产品方案与设计文档）

## License

MIT License

Copyright (c) 2026

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
