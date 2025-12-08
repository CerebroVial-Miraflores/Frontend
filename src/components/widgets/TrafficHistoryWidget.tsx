import React, { useEffect, useState } from 'react';
import {
    ComposedChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip as RechartsTooltip,
    ResponsiveContainer,
    Area,
    ReferenceLine
} from 'recharts';

interface HistoricalDataPoint {
    timestamp: string;
    total_vehicles: number;
    congestion_level: string;
    is_prediction: boolean;
    type?: string;
    congestion_score?: number; // 0, 1, 2 for chart
}

interface HistoryResponse {
    camera_id: string;
    history: HistoricalDataPoint[];
    prediction?: {
        predicted_congestion_15min: string;
        predicted_congestion_30min: string;
        predicted_congestion_45min: string;
        predicted_vehicles_15min?: number;
        predicted_vehicles_30min?: number;
        predicted_vehicles_45min?: number;
    };
}

interface TrafficHistoryWidgetProps {
    cameraId: string;
}

const getCongestionScore = (level: string): number => {
    const l = (level || '').toLowerCase();
    if (l === 'high' || l === 'moderado') return 1;
    if (l === 'heavy' || l === 'alto') return 2;
    return 0; // Low/Normal
};

export const TrafficHistoryWidget: React.FC<TrafficHistoryWidgetProps> = ({ cameraId }) => {
    const [historyData, setHistoryData] = useState<HistoricalDataPoint[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(false);

    useEffect(() => {
        const fetchHistory = async () => {
            setLoadingHistory(true);
            try {
                const response = await fetch(`http://localhost:8001/predictions/history/${cameraId}`);
                if (!response.ok) throw new Error('Failed to fetch history');

                const data: HistoryResponse = await response.json();

                if (!data.history || data.history.length === 0) {
                    setHistoryData([]);
                    return;
                }

                // Process history data
                const chartData: HistoricalDataPoint[] = data.history.map(h => ({
                    ...h,
                    type: 'real',
                    congestion_score: getCongestionScore(h.congestion_level)
                }));

                // Ensure we display "Now" clearly. 
                // We'll mark the last real point as "Now" for the reference line.
                // To achieve ~75% history vs 25% prediction (3 points), we need roughly 9 history points.
                // Let's keep the last 12 points of history to be safe and give a bit more context (80%).
                // If we want exactly 3/4 (75%), we need 9 real points vs 3 pred points (9/12 = 0.75).
                const slicedHistory = chartData.slice(-10);

                // Add prediction points
                if (data.prediction) {
                    const lastVal = slicedHistory[slicedHistory.length - 1]?.total_vehicles || 0;
                    const p = data.prediction as any;

                    // Use explicit values or fallback logic
                    const v15 = p.predicted_vehicles_15min ?? Math.max(0, lastVal + (p.predicted_congestion_15min === 'Heavy' ? 20 : -5));
                    const v30 = p.predicted_vehicles_30min ?? Math.max(0, v15 + (p.predicted_congestion_30min === 'Heavy' ? 20 : -5));
                    const v45 = p.predicted_vehicles_45min ?? Math.max(0, v30 + (p.predicted_congestion_45min === 'Heavy' ? 20 : -5));

                    const now = new Date();
                    // Helper to format future time roughly (just for display)
                    const formatFuture = (min: number) => {
                        const t = new Date(now.getTime() + min * 60000);
                        return t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    };

                    slicedHistory.push({
                        timestamp: formatFuture(15),
                        total_vehicles: v15,
                        congestion_level: p.predicted_congestion_15min,
                        congestion_score: getCongestionScore(p.predicted_congestion_15min),
                        is_prediction: true,
                        type: 'pred'
                    });
                    slicedHistory.push({
                        timestamp: formatFuture(30),
                        total_vehicles: v30,
                        congestion_level: p.predicted_congestion_30min,
                        congestion_score: getCongestionScore(p.predicted_congestion_30min),
                        is_prediction: true,
                        type: 'pred'
                    });
                    slicedHistory.push({
                        timestamp: formatFuture(45),
                        total_vehicles: v45,
                        congestion_level: p.predicted_congestion_45min,
                        congestion_score: getCongestionScore(p.predicted_congestion_45min),
                        is_prediction: true,
                        type: 'pred'
                    });
                }
                setHistoryData(slicedHistory);
            } catch (err) {
                console.error("Failed to fetch history", err);
            } finally {
                setLoadingHistory(false);
            }
        };

        fetchHistory();
    }, [cameraId]);

    // Calculate index for "Now" line (last non-prediction point)
    // Avoid findLastIndex for compatibility
    let splitPoint = '';
    for (let i = historyData.length - 1; i >= 0; i--) {
        if (!historyData[i].is_prediction) {
            splitPoint = historyData[i].timestamp;
            break;
        }
    }

    return (
        <div className="w-full h-full p-6 bg-[#0A0A0A] flex flex-col">
            <h3 className="text-xl font-bold text-white mb-2">Tendencia de Tráfico y Predicción</h3>
            <p className="text-gray-400 mb-6 text-sm">
                <span className="text-blue-400 font-bold">—— Vehículos</span> vs
                <span className="text-amber-400 font-bold ml-2">-- Congestión</span>
            </p>

            {loadingHistory ? (
                <div className="flex-1 flex items-center justify-center text-gray-500">Cargando datos...</div>
            ) : (
                <div className="flex-1 w-full min-h-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={historyData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="colorReal" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3} />
                                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#333" vertical={false} />

                            <XAxis
                                dataKey="timestamp"
                                stroke="#666"
                                tick={{ fill: '#666', fontSize: 12 }}
                            />

                            {/* Left Axis: Vehicles */}
                            <YAxis
                                yAxisId="left"
                                stroke="#3B82F6"
                                tick={{ fill: '#3B82F6', fontSize: 12 }}
                                label={{ value: 'Vehículos', angle: -90, position: 'insideLeft', fill: '#3B82F6' }}
                            />

                            {/* Right Axis: Congestion */}
                            <YAxis
                                yAxisId="right"
                                orientation="right"
                                stroke="#F59E0B"
                                tick={{ fill: '#F59E0B', fontSize: 12 }}
                                ticks={[0, 1, 2]}
                                domain={[0, 2]}
                                tickFormatter={(val) => val === 0 ? 'Bajo' : val === 1 ? 'Medio' : 'Alto'}
                            />

                            <RechartsTooltip
                                contentStyle={{ backgroundColor: '#1A1A1A', border: '1px solid #333', color: '#fff' }}
                                itemStyle={{ color: '#fff' }}
                                labelStyle={{ color: '#888' }}
                            />

                            {/* Reference Line for "NOW" */}
                            {splitPoint && (
                                <ReferenceLine
                                    x={splitPoint}
                                    stroke="#fff"
                                    strokeDasharray="3 3"
                                    label={{ position: 'top', value: 'AHORA', fill: '#fff', fontSize: 10 }}
                                />
                            )}

                            {/* Vehicles Area */}
                            <Area
                                yAxisId="left"
                                type="monotone"
                                dataKey="total_vehicles"
                                stroke="#3B82F6"
                                fillOpacity={1}
                                fill="url(#colorReal)"
                                strokeWidth={3}
                                name="Vehículos"
                            />

                            {/* Congestion Line */}
                            <Line
                                yAxisId="right"
                                type="stepAfter"
                                dataKey="congestion_score"
                                stroke="#F59E0B"
                                strokeWidth={2}
                                dot={false}
                                name="Congestión"
                            />
                        </ComposedChart>
                    </ResponsiveContainer>
                </div>
            )}
        </div>
    );
};
