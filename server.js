const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const ENV = process.env.NODE_ENV || 'development';

app.use(cors());
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.static(__dirname));

const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'lightning-records.json');
const LOG_FILE = path.join(DATA_DIR, 'server.log');

function ensureDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }
}

function log(message, level = 'INFO') {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] [${level}] ${message}\n`;
    console.log(logMessage.trim());
    try {
        fs.appendFileSync(LOG_FILE, logMessage);
    } catch (e) {}
}

function readData() {
    ensureDataDir();
    try {
        if (fs.existsSync(DATA_FILE)) {
            const data = fs.readFileSync(DATA_FILE, 'utf8');
            const parsed = JSON.parse(data);
            return Array.isArray(parsed) ? parsed : [];
        }
    } catch (err) {
        log(`读取数据文件失败: ${err.message}`, 'ERROR');
    }
    return [];
}

function writeData(data) {
    ensureDataDir();
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
        return true;
    } catch (err) {
        log(`写入数据文件失败: ${err.message}`, 'ERROR');
        return false;
    }
}

function validateLightningData(lightningData) {
    if (!lightningData || typeof lightningData !== 'object') {
        return { valid: false, error: 'lightningData 必须是对象' };
    }

    const requiredFields = ['segmentCount', 'maxDepth', 'seed'];
    for (const field of requiredFields) {
        if (!(field in lightningData)) {
            return { valid: false, error: `缺少必要字段: ${field}` };
        }
    }

    if (!Array.isArray(lightningData.segments)) {
        return { valid: false, error: 'segments 必须是数组' };
    }

    for (let i = 0; i < lightningData.segments.length; i++) {
        const seg = lightningData.segments[i];
        if (seg.x === undefined || seg.y === undefined) {
            return { valid: false, error: `segment ${i} 缺少坐标字段` };
        }
        if (seg.timestamp === undefined) {
            return { valid: false, error: `segment ${i} 缺少时间戳` };
        }
    }

    return { valid: true };
}

function generateSnowflakeId() {
    const epoch = 1700000000000;
    const timestamp = Date.now() - epoch;
    const random = Math.floor(Math.random() * 4095);
    return (timestamp << 12) | random;
}

app.use((req, res, next) => {
    log(`${req.method} ${req.path} - IP: ${req.ip}`);
    next();
});

app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        timestamp: Date.now(),
        uptime: process.uptime(),
        environment: ENV,
        message: '雷电模拟器服务器运行正常'
    });
});

app.get('/api/lightning', (req, res) => {
    try {
        const { page = 1, limit = 50, sort = 'desc', start, end, minScore } = req.query;
        let data = readData();

        if (start) {
            data = data.filter(r => r.timestamp >= parseInt(start));
        }
        if (end) {
            data = data.filter(r => r.timestamp <= parseInt(end));
        }
        if (minScore) {
            data = data.filter(r => r.score >= parseInt(minScore));
        }

        if (sort === 'asc') {
            data.sort((a, b) => a.timestamp - b.timestamp);
        } else {
            data.sort((a, b) => b.timestamp - a.timestamp);
        }

        const pageNum = parseInt(page);
        const limitNum = parseInt(limit);
        const total = data.length;
        const paginatedData = data.slice((pageNum - 1) * limitNum, pageNum * limitNum);

        res.json({
            success: true,
            pagination: {
                page: pageNum,
                limit: limitNum,
                total,
                pages: Math.ceil(total / limitNum)
            },
            count: paginatedData.length,
            data: paginatedData
        });
    } catch (error) {
        log(`获取记录失败: ${error.message}`, 'ERROR');
        res.status(500).json({
            success: false,
            message: '获取记录失败',
            error: ENV === 'development' ? error.message : undefined
        });
    }
});

app.post('/api/lightning', (req, res) => {
    try {
        const { score, complexity, accuracy, lightningData } = req.body;

        if (score === undefined || complexity === undefined || accuracy === undefined) {
            return res.status(400).json({
                success: false,
                message: '缺少必要参数: score, complexity, accuracy'
            });
        }

        const validation = validateLightningData(lightningData);
        if (!validation.valid) {
            log(`数据验证失败: ${validation.error}`, 'WARN');
            return res.status(400).json({
                success: false,
                message: validation.error
            });
        }

        const now = Date.now();
        const isoTimestamp = new Date().toISOString();

        const timeSeriesStats = lightningData.segments.length > 0 ? {
            startTimeMs: Math.min(...lightningData.segments.map(s => s.timestamp)),
            endTimeMs: Math.max(...lightningData.segments.map(s => s.timestamp)),
            durationMs: Math.max(...lightningData.segments.map(s => s.timestamp)) - 
                       Math.min(...lightningData.segments.map(s => s.timestamp)),
            timeStepCounts: lightningData.segments.reduce((acc, s) => {
                const second = Math.floor(s.timestamp / 100);
                acc[second] = (acc[second] || 0) + 1;
                return acc;
            }, {})
        } : null;

        const record = {
            id: generateSnowflakeId(),
            version: '2.0.0',
            serverTimestamp: now,
            serverISOTime: isoTimestamp,
            clientDate: new Date().toLocaleString('zh-CN'),
            score: parseInt(score) || 0,
            complexity: parseInt(complexity) || 0,
            accuracy: parseInt(accuracy) || 0,
            metadata: {
                userAgent: req.get('User-Agent') || 'Unknown',
                ip: req.ip || 'Unknown',
                referer: req.get('Referer') || undefined
            },
            lightningData: {
                segmentCount: lightningData.segmentCount,
                connected: lightningData.connected || false,
                maxDepth: lightningData.maxDepth,
                seed: lightningData.seed,
                startPosition: lightningData.startPosition || { x: 450, y: 150 },
                connectTimeMs: lightningData.connectTime || null,
                totalDurationMs: lightningData.totalDuration || null,
                timeSeriesStats,
                segments: lightningData.segments.map(seg => ({
                    x: seg.x,
                    y: seg.y,
                    parent: seg.parent,
                    level: seg.level,
                    timestamp: seg.timestamp,
                    opacity: seg.opacity,
                    branchId: seg.branchId
                }))
            }
        };

        const data = readData();
        data.push(record);

        if (writeData(data)) {
            log(`记录已保存 - ID: ${record.id}, 得分: ${score}, 分支数: ${lightningData.segmentCount}`);
            res.json({
                success: true,
                message: '记录已保存',
                recordId: record.id,
                timestamp: now
            });
        } else {
            res.status(500).json({
                success: false,
                message: '数据保存失败'
            });
        }
    } catch (error) {
        log(`保存记录异常: ${error.message}`, 'ERROR');
        res.status(500).json({
            success: false,
            message: '服务器内部错误',
            error: ENV === 'development' ? error.stack : undefined
        });
    }
});

app.get('/api/lightning/:id', (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const data = readData();
        const record = data.find(r => r.id === id);

        if (record) {
            res.json({
                success: true,
                data: record
            });
        } else {
            res.status(404).json({
                success: false,
                message: '记录不存在'
            });
        }
    } catch (error) {
        log(`获取单条记录失败: ${error.message}`, 'ERROR');
        res.status(500).json({
            success: false,
            message: '获取记录失败'
        });
    }
});

app.get('/api/lightning/stats', (req, res) => {
    try {
        const data = readData();

        if (data.length === 0) {
            return res.json({
                success: true,
                summary: {
                    totalRecords: 0,
                    totalScore: 0,
                    maxScore: 0,
                    avgScore: 0,
                    avgComplexity: 0,
                    avgAccuracy: 0,
                    avgSegments: 0,
                    avgDurationMs: 0
                },
                distribution: {
                    scoreRanges: {},
                    complexityRanges: {},
                    accuracyRanges: {}
                },
                timestamps: {
                    firstRecord: null,
                    lastRecord: null,
                    timeSpanDays: 0
                }
            });
        }

        const totalScore = data.reduce((sum, r) => sum + r.score, 0);
        const maxScore = Math.max(...data.map(r => r.score));
        const avgScore = totalScore / data.length;
        const avgComplexity = data.reduce((sum, r) => sum + r.complexity, 0) / data.length;
        const avgAccuracy = data.reduce((sum, r) => sum + r.accuracy, 0) / data.length;
        const avgSegments = data.reduce((sum, r) => sum + (r.lightningData?.segmentCount || 0), 0) / data.length;
        const avgDuration = data.reduce((sum, r) => sum + (r.lightningData?.totalDurationMs || 0), 0) / data.length;

        const timestamps = data.map(r => r.serverTimestamp).filter(Boolean);
        const firstRecord = timestamps.length > 0 ? Math.min(...timestamps) : null;
        const lastRecord = timestamps.length > 0 ? Math.max(...timestamps) : null;
        const timeSpanDays = firstRecord && lastRecord ? (lastRecord - firstRecord) / (1000 * 60 * 60 * 24) : 0;

        const scoreRanges = { '0-100': 0, '100-200': 0, '200-300': 0, '300+': 0 };
        const complexityRanges = { '0-50': 0, '50-100': 0, '100-200': 0, '200+': 0 };
        const accuracyRanges = { '0-25%': 0, '25-50%': 0, '50-75%': 0, '75-100%': 0 };

        for (const r of data) {
            if (r.score < 100) scoreRanges['0-100']++;
            else if (r.score < 200) scoreRanges['100-200']++;
            else if (r.score < 300) scoreRanges['200-300']++;
            else scoreRanges['300+']++;

            if (r.complexity < 50) complexityRanges['0-50']++;
            else if (r.complexity < 100) complexityRanges['50-100']++;
            else if (r.complexity < 200) complexityRanges['100-200']++;
            else complexityRanges['200+']++;

            if (r.accuracy < 25) accuracyRanges['0-25%']++;
            else if (r.accuracy < 50) accuracyRanges['25-50%']++;
            else if (r.accuracy < 75) accuracyRanges['50-75%']++;
            else accuracyRanges['75-100%']++;
        }

        res.json({
            success: true,
            summary: {
                totalRecords: data.length,
                totalScore,
                maxScore,
                avgScore: Math.round(avgScore * 100) / 100,
                avgComplexity: Math.round(avgComplexity * 100) / 100,
                avgAccuracy: Math.round(avgAccuracy * 100) / 100,
                avgSegments: Math.round(avgSegments * 100) / 100,
                avgDurationMs: Math.round(avgDuration)
            },
            distribution: {
                scoreRanges,
                complexityRanges,
                accuracyRanges
            },
            timestamps: {
                firstRecord,
                lastRecord,
                timeSpanDays: Math.round(timeSpanDays * 100) / 100
            }
        });
    } catch (error) {
        log(`获取统计失败: ${error.message}`, 'ERROR');
        res.status(500).json({
            success: false,
            message: '获取统计失败'
        });
    }
});

app.get('/api/lightning/export/:format?', (req, res) => {
    try {
        const format = req.params.format || 'json';
        const data = readData();

        if (format === 'csv') {
            const headers = ['id', 'serverISOTime', 'score', 'complexity', 'accuracy', 'segmentCount', 'maxDepth', 'seed'];
            const csv = [
                headers.join(','),
                ...data.map(r => [
                    r.id,
                    r.serverISOTime,
                    r.score,
                    r.complexity,
                    r.accuracy,
                    r.lightningData?.segmentCount || 0,
                    r.lightningData?.maxDepth || 0,
                    r.lightningData?.seed || ''
                ].join(','))
            ].join('\n');

            res.setHeader('Content-Type', 'text/csv; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="lightning-export-${Date.now()}.csv"`);
            res.send(csv);
        } else {
            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Content-Disposition', `attachment; filename="lightning-export-${Date.now()}.json"`);
            res.json({
                exportDate: new Date().toISOString(),
                recordCount: data.length,
                records: data
            });
        }
    } catch (error) {
        log(`导出失败: ${error.message}`, 'ERROR');
        res.status(500).json({
            success: false,
            message: '导出失败'
        });
    }
});

app.delete('/api/lightning/:id', (req, res) => {
    try {
        const id = parseInt(req.params.id);
        let data = readData();

        const initialLength = data.length;
        data = data.filter(r => r.id !== id);

        if (data.length < initialLength) {
            writeData(data);
            log(`记录已删除 - ID: ${id}`);
            res.json({
                success: true,
                message: '记录已删除'
            });
        } else {
            res.status(404).json({
                success: false,
                message: '记录不存在'
            });
        }
    } catch (error) {
        log(`删除记录失败: ${error.message}`, 'ERROR');
        res.status(500).json({
            success: false,
            message: '删除失败'
        });
    }
});

app.delete('/api/lightning', (req, res) => {
    try {
        if (writeData([])) {
            log('所有记录已清除', 'WARN');
            res.json({
                success: true,
                message: '所有记录已清除'
            });
        } else {
            res.status(500).json({
                success: false,
                message: '清除失败'
            });
        }
    } catch (error) {
        log(`清除记录失败: ${error.message}`, 'ERROR');
        res.status(500).json({
            success: false,
            message: '清除失败'
        });
    }
});

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'API 端点不存在',
        path: req.path
    });
});

app.use((error, req, res, next) => {
    log(`未处理异常: ${error.message}`, 'ERROR');
    res.status(500).json({
        success: false,
        message: '服务器内部错误',
        error: ENV === 'development' ? error.message : undefined
    });
});

process.on('SIGINT', () => {
    log('服务器正在关闭...', 'INFO');
    process.exit(0);
});

app.listen(PORT, () => {
    log(`========================================`);
    log(`⚡ 雷电模拟器服务器已启动`);
    log(`📍 服务地址: http://localhost:${PORT}`);
    log(`🌍 环境模式: ${ENV}`);
    log(`📁 数据目录: ${DATA_DIR}`);
    log(`========================================`);
    console.log(`
📊 API 端点:
   GET  /api/health                 - 健康检查
   GET  /api/lightning              - 获取记录列表 (支持分页过滤)
   GET  /api/lightning/:id          - 获取单条记录
   POST /api/lightning              - 保存新记录
   GET  /api/lightning/stats        - 获取统计数据
   GET  /api/lightning/export/:format - 导出数据 (json/csv)
   DELETE /api/lightning/:id        - 删除单条记录
   DELETE /api/lightning            - 清除所有记录

📝 查询参数:
   page, limit, sort(asc/desc), start, end, minScore

🚀 访问: http://localhost:${PORT}
`);
});
