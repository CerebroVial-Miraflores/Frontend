import React, { useEffect, useState } from 'react';
import {
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip as RechartsTooltip,
    ResponsiveContainer,
    Area,
    AreaChart
} from 'recharts';

interface HistoricalDataPoint {
    timestamp: string;
    total_vehicles: number;
    congestion_level: string;
    is_prediction: boolean;
    type?: string;
}

interface HistoryResponse {
    camera_id: string;
    history: HistoricalDataPoint[];
    prediction?: {
        predicted_congestion_15min: string;
        predicted_congestion_30min: string;
        predicted_congestion_45min: string;
    };
}

interface TrafficHistoryWidgetProps {
    cameraId: string;
}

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

                const chartData: HistoricalDataPoint[] = data.history.map(h => ({
                    ...h,
                    type: 'real'
                }));

                // Add prediction points
                if (data.prediction) {
                    const lastVal = chartData[chartData.length - 1]?.total_vehicles || 0;

                    // Helper to Estimate trend based on congestion level
                    // In a real app, we'd use the explicit 'predicted_vehicles' from the API
                    // But for now sticking to the existing logic or better: use the API values if available?
                    // The API *DOES* provide predicted_vehicles now! 
                    // Let's check the API response structure I verified earlier:
                    // "predicted_vehicles_15min": 9

                    // The interface HistoryResponse above doesn't map them yet. Let's update it.
                    // Actually, let's look at the verified response:
                    /*
                    "prediction": {
                        "current_congestion_level": "High",
                        "predicted_vehicles_15min": 9,
                        ...
                    }
                    */

                    const p = data.prediction as any; // Cast for now to access new fields safely

                    const v15 = p.predicted_vehicles_15min ?? Math.max(0, lastVal + (p.predicted_congestion_15min === 'Heavy' ? 20 : -5));
                    const v30 = p.predicted_vehicles_30min ?? Math.max(0, v15 + (p.predicted_congestion_30min === 'Heavy' ? 20 : -5));
                    const v45 = p.predicted_vehicles_45min ?? Math.max(0, v30 + (p.predicted_congestion_45min === 'Heavy' ? 20 : -5));

                    chartData.push({
                        timestamp: '+15m',
                        total_vehicles: v15,
                        congestion_level: p.predicted_congestion_15min,
                        is_prediction: true,
                        type: 'pred'
                    });
                    chartData.push({
                        timestamp: '+30m',
                        total_vehicles: v30,
                        congestion_level: p.predicted_congestion_30min,
                        is_prediction: true,
                        type: 'pred'
                    });
                    chartData.push({
                        timestamp: '+45m',
                        total_vehicles: v45,
                        congestion_level: p.predicted_congestion_45min,
                        is_prediction: true,
                        type: 'pred'
                    });
                }
                setHistoryData(chartData);
            } catch (err) {
                console.error("Failed to fetch history", err);
            } finally {
                setLoadingHistory(false);
            }
        };

        fetchHistory();
    }, [cameraId]);

    return (
        <div className="w-full h-full p-6 bg-[#0A0A0A] flex flex-col">
            <h3 className="text-xl font-bold text-white mb-2">Tendencia de Tráfico y Predicción</h3>
            <p className="text-gray-400 mb-6 text-sm">Mostrando historial reciente y predicción a corto plazo.</p>

            {loadingHistory ? (
                <div className="flex-1 flex items-center justify-center text-gray-500">Cargando datos...</div>
            ) : (
                <div className="flex-1 w-full min-h-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={historyData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="colorReal" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3} />
                                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#333" vertical={false} />
                            <XAxis dataKey="timestamp" stroke="#666" tick={{ fill: '#666', fontSize: 12 }} />
                            <YAxis stroke="#666" tick={{ fill: '#666', fontSize: 12 }} />
                            <RechartsTooltip
                                contentStyle={{ backgroundColor: '#1A1A1A', border: '1px solid #333', color: '#fff' }}
                                itemStyle={{ color: '#fff' }}
                            />
                            <Area
                                type="monotone"
                                dataKey="total_vehicles"
                                stroke="#3B82F6"
                                fillOpacity={1}
                                fill="url(#colorReal)"
                                strokeWidth={3}
                                name="Vehículos"
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            )}
        </div>
    );
};
