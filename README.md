# ⚡ 雷电形成与先导模拟 v2.0

> 基于分形介电击穿模型的闪电形成过程模拟系统

[![Version](https://img.shields.io/badge/version-2.0.0-blue.svg)](/)
[![Node.js](https://img.shields.io/badge/node-%3E%3D14.0.0-green.svg)](/)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](/)

---

## 📋 目录

- [核心特性](#核心特性)
- [快速开始](#快速开始)
- [API 文档](#api-文档)
- [数据模型](#数据模型)
- [随机种子系统](#随机种子系统)
- [分形算法说明](#分形算法说明)
- [项目结构](#项目结构)
- [更新日志](#更新日志)

---

## ✨ 核心特性

### 🎯 v2.0 新特性

- ✅ **流水线化生成-渲染架构** - 生成与渲染分离，实现流畅的生长动画
- ✅ **毫秒级时间戳记录** - 每个分支节点记录精确生成时间，支持回放
- ✅ **多源随机数种子系统** - 确保每次闪电形态100%唯一
- ✅ **增强的数据验证** - 服务端完整数据校验，确保数据完整性
- ✅ **会话追踪机制** - 会话ID + 闪电计数器实现完全可追溯性
- ✅ **多样化导出格式** - 支持 JSON/CSV 两种格式导出
- ✅ **健康检查端点** - 便于部署和监控
- ✅ **结构化日志系统** - 完整的请求日志和错误日志

### 🎮 游戏特性

- 🌩️ **分形闪电生成** - 基于介电击穿模型的真实分形算法
- ⚡ **梯级先导模拟** - 向下生长的电离通道
- 🔺 **迎击先导响应** - 地面目标向上触发迎击
- 💥 **主回击动画** - 两者连接后的发光效果
- 📊 **实时参数调节** - 生长速度、发光强度、闪烁频率
- 🎯 **目标击中判定** - 塔楼、树木、建筑三种目标
- 📈 **复杂度评分** - 基于分支数量和层级深度
- 💾 **数据持久化** - 完整的闪电形态和时间序列存储

---

## 🚀 快速开始

### 环境要求

- Node.js >= 14.0.0
- 现代浏览器 (支持 Canvas API)

### 安装与运行

```bash
# 克隆项目
git clone <repository-url>
cd lightning-simulator

# 安装依赖
npm install

# 开发模式运行
npm run dev          # Linux/Mac
npm run win-dev      # Windows

# 生产模式运行
npm run start        # Linux/Mac
npm run win-start    # Windows

# 浏览器访问
open http://localhost:3000
```

### 纯前端运行

直接在浏览器中打开 `index.html` 即可体验完整功能，数据将保存在 localStorage 中。

---

## 📡 API 文档

### 基础信息

| 项 | 值 |
|----|----|
| 基础地址 | `http://localhost:3000` |
| 数据格式 | JSON |
| 字符编码 | UTF-8 |

### 端点列表

#### 1. 健康检查

```http
GET /api/health
```

**响应示例:**
```json
{
  "success": true,
  "timestamp": 1718000000000,
  "uptime": 1234.56,
  "environment": "development",
  "message": "雷电模拟器服务器运行正常"
}
```

#### 2. 获取闪电记录列表

```http
GET /api/lightning?page=1&limit=50&sort=desc&minScore=100
```

**查询参数:**

| 参数 | 类型 | 默认 | 说明 |
|------|------|------|------|
| page | number | 1 | 页码 |
| limit | number | 50 | 每页数量 |
| sort | string | desc | 排序方式 asc/desc |
| minScore | number | - | 最低得分过滤 |
| start | number | - | 开始时间戳 |
| end | number | - | 结束时间戳 |

**响应示例:**
```json
{
  "success": true,
  "pagination": {
    "page": 1,
    "limit": 50,
    "total": 128,
    "pages": 3
  },
  "count": 50,
  "data": [...]
}
```

#### 3. 保存闪电记录

```http
POST /api/lightning
Content-Type: application/json

{
  "score": 256,
  "complexity": 128,
  "accuracy": 85,
  "lightningData": {
    "segmentCount": 256,
    "maxDepth": 15,
    "seed": 1718000000000,
    "segments": [...]
  }
}
```

**响应示例:**
```json
{
  "success": true,
  "message": "记录已保存",
  "recordId": "2784152345678",
  "timestamp": 1718000000000
}
```

#### 4. 获取单条记录详情

```http
GET /api/lightning/:id
```

#### 5. 获取统计数据

```http
GET /api/lightning/stats
```

**响应示例:**
```json
{
  "success": true,
  "summary": {
    "totalRecords": 128,
    "totalScore": 32768,
    "maxScore": 512,
    "avgScore": 256,
    "avgComplexity": 128,
    "avgAccuracy": 78.5,
    "avgSegments": 192,
    "avgDurationMs": 2500
  },
  "distribution": {
    "scoreRanges": { "0-100": 10, "100-200": 45, ... },
    "complexityRanges": { ... },
    "accuracyRanges": { ... }
  },
  "timestamps": {
    "firstRecord": 1718000000000,
    "lastRecord": 1718999999999,
    "timeSpanDays": 11.57
  }
}
```

#### 6. 导出数据

```http
GET /api/lightning/export/json
GET /api/lightning/export/csv
```

#### 7. 删除记录

```http
DELETE /api/lightning/:id
DELETE /api/lightning          # 清空所有记录
```

---

## 📊 数据模型

### 闪电记录完整结构

```javascript
{
  id: "SnowflakeID",           // 雪花算法生成ID
  version: "2.0.0",            // 数据结构版本
  serverTimestamp: 1718000000000,
  serverISOTime: "2024-06-10T12:00:00.000Z",
  clientDate: "2024/6/10 12:00:00",
  score: 256,
  complexity: 128,
  accuracy: 85,
  
  metadata: {
    userAgent: "Mozilla/5.0 ...",
    ip: "::1",
    referer: "http://localhost:3000"
  },
  
  lightningData: {
    segmentCount: 256,
    connected: true,
    maxDepth: 15,
    seed: 1718000000000,
    rngSeed: 1718000000000,
    sessionId: "abc123def456...",
    totalDuration: 2500,
    connectTime: 1800,
    
    generationParams: {
      maxDepth: 15,
      branchProbability: 0.35,
      angleBaseVariation: -0.08,
      stepLengthVariation: 1.15,
      branchAngleVariation: 0.75
    },
    
    timeSeriesStats: {
      startTimeMs: 0,
      endTimeMs: 2500,
      durationMs: 2500,
      uniqueTimestamps: 64,
      frames: 150
    },
    
    startPosition: { x: 450, y: 120 },
    
    segments: [
      {
        x: 450, y: 120,
        parent: null,
        level: 0,
        timestamp: 0,
        opacity: 1,
        branchId: 0
      },
      // ... 更多段
    ],
    
    upwardLeaderSegments: [
      // 迎击先导段数据
    ],
    
    clientMetadata: {
      timestamp: 1718000000000,
      isoTime: "2024-06-10T12:00:00.000Z",
      userAgent: "...",
      screenSize: { width: 1920, height: 1080 },
      viewport: { width: 1200, height: 800 }
    }
  }
}
```

### Segment 段结构

| 字段 | 类型 | 说明 |
|------|------|------|
| x | number | X坐标 |
| y | number | Y坐标 |
| parent | number | 父段索引 |
| level | number | 层级深度 |
| timestamp | number | 相对生成时间(ms) |
| opacity | number | 不透明度 |
| branchId | number | 分支ID |

---

## 🎲 随机种子系统

### 多样性保障机制

v2.0 实现了 5 源熵池种子生成系统，确保每一次闪电形态绝对唯一：

```
种子 = 时间戳(ms) × 10^7 
       + performance.now(μs) 
       + 随机扰动(0-10^6)
       + 鼠标位置熵
       + 会话计数器
```

### 可复现性设计

- 每次闪电使用独立的 LCG 伪随机数生成器
- 种子值完整保存在记录中
- 相同种子 + 相同参数 = 完全相同的闪电形态
- 支持科学研究和艺术创作的可复现性

### LCG 算法参数

```javascript
class RNG {
  constructor(seed) {
    this.state = seed;
  }
  
  next() {
    // LCG 标准参数: glibc 同款
    this.state = (this.state * 1103515245 + 12345) & 0x7fffffff;
    return this.state / 0x7fffffff;
  }
}
```

---

## 🔬 分形算法说明

### 介电击穿模型 (Dielectric Breakdown Model)

### 核心参数

| 参数 | 范围 | 说明 |
|------|------|------|
| maxDepth | 10-18 | 最大生长层级 |
| branchProbability | 0.2-0.45 | 每步分支概率 |
| stepLength | 12-30px | 单步延伸长度 |
| angleRange | ±0.75 rad | 角度随机范围 |
| gradientWeight | 0.4 | 电势场引导权重 |

### 生长规则

1. **活跃前端**: 只有最末端段可继续生长
2. **概率分支**: 每步按概率产生 0-2 个新分支
3. **电势引导**: 40% 朝向电场方向 + 60% 随机游走
4. **终止条件**: 触及地面/目标 或 达到最大深度

---

## 📁 项目结构

```
lightning-simulator/
├── index.html              # 主页面
├── style.css              # 样式文件
├── game_pipeline.js       # v2.0 核心逻辑（流水线架构）
├── server.js              # Express 后端服务器
├── package.json           # 项目配置
├── README.md              # 本文档
└── data/                  # 数据目录（自动创建）
    ├── lightning-records.json  # 闪电数据存储
    └── server.log         # 服务器日志
```

---

## 📝 更新日志

### v2.0.0 (2024-06-10)

✨ **新特性**
- 重构为流水线化生成-渲染架构
- 实现毫秒级时间戳记录系统
- 多源随机数种子多样性保障
- 新增完整的数据验证层
- 新增健康检查端点
- 新增 JSON/CSV 导出功能
- 新增结构化日志系统

🔧 **改进**
- 数据模型升级到 v2 结构
- 增加会话追踪机制
- 优化错误处理流程
- 增强服务端数据校验
- 改进客户端参数反馈

🐛 **修复**
- 修复随机种子重复导致形态相同的问题
- 修复长路径回击动画不同步的问题
- 修复时间序列不完整的问题

### v1.0.0 (2024-05-15)

- 初始版本发布
- 基础分形闪电生成
- 简单的后端存储

---

## 🤝 贡献指南

欢迎提交 Issue 和 Pull Request！

1. Fork 本项目
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启 Pull Request

---

## 📄 许可证

MIT License - 详见 LICENSE 文件

---

## ⚡ 致谢

本项目灵感来源于真实的雷电物理过程：
- 梯级先导 (Stepped Leader)
- 迎击先导 (Upward Leader)
- 主回击 (Return Stroke)

感谢所有分形几何学和雷电物理学的研究者！

---

**Enjoy the lightning! ⚡⚡⚡**
