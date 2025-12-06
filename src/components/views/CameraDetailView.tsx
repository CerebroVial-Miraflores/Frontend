import React from 'react';
import { ArrowLeft, Car, Activity, Zap, Users, AlertTriangle, Camera } from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { predictionService, type PredictionResult } from '../../services/predictionService';

interface CameraDetailViewProps {
    cameraId: string;
    onBack: () => void;
}

export const CameraDetailView = ({ cameraId, onBack }: CameraDetailViewProps) => {
    const [metrics, setMetrics] = React.useState({
        vehiclesPerHour: 0,
        avgSpeed: 0,
        congestionLevel: 'Bajo',
        density: '0%',
        pedestrians: 0,
        incidents: 0,
        fps: 0,
        bitrate: 0,
        latency: 0,
        flowRate: 0 // Added flow rate potentially from backend or derived
    });

    const [prediction, setPrediction] = React.useState<PredictionResult | null>(null);
    const [viewMode, setViewMode] = React.useState<'raw' | 'processed'>('processed');
    const [quality, setQuality] = React.useState<'low' | 'medium' | 'high'>('high');

    // Quality presets
    const getQualityParams = (q: string) => {
        switch (q) {
            case 'low': return '&width=480&quality=50';
            case 'high': return '&width=1280&quality=85';
            case 'medium':
            default: return '&width=640&quality=70';
        }
    };

    // cameraId comes as "CAM_001", so we use it directly.
    const formattedCameraId = cameraId;

    // Fetch prediction periodically
    React.useEffect(() => {
        const fetchPrediction = async () => {
            try {
                // Parse density "50%" -> 50.0
                const densityVal = parseFloat(metrics.density.replace('%', '')) || 0;

                const result = await predictionService.predictTraffic({
                    camera_id: formattedCameraId,
                    total_vehicles: metrics.vehiclesPerHour, // Using this as proxy for now
                    occupancy_rate: densityVal / 100, // Approx
                    flow_rate_per_min: metrics.vehiclesPerHour / 60, // Estimate flow per min
                    avg_speed: metrics.avgSpeed,
                    avg_density: densityVal
                });

                setPrediction(result);
            } catch (err) {
                console.error("Prediction fetch failed", err);
            }
        };

        // Call immediately then interval
        if (metrics.vehiclesPerHour > 0 || metrics.avgSpeed > 0) {
            fetchPrediction();
        }

        const interval = setInterval(fetchPrediction, 10000); // 10s
        return () => clearInterval(interval);
    }, [metrics.vehiclesPerHour, metrics.avgSpeed, metrics.density, formattedCameraId]);

    React.useEffect(() => {
        // Connect to SSE stream
        const eventSource = new EventSource(`http://localhost:8000/stream/${formattedCameraId}`);

        eventSource.addEventListener('analysis', (event) => {
            try {
                // console.log("SSE Message received:", event.data);
                const data = JSON.parse(event.data);
                // console.log("Parsed SSE Data:", data);
                setMetrics({
                    vehiclesPerHour: data.total_vehicles || 0,
                    avgSpeed: data.avg_speed || 0,
                    congestionLevel: data.congestion_level || 'Bajo',
                    density: data.density || '0%',
                    pedestrians: data.pedestrians || 0,
                    incidents: data.incidents || 0,
                    fps: data.system?.fps || 0,
                    bitrate: data.system?.bitrate_mbps || 0,
                    latency: data.system?.latency_ms || 0,
                    flowRate: data.flow_rate_per_min || 0
                });
            } catch (e) {
                console.error("Error parsing SSE data", e);
            }
        });

        eventSource.onerror = (e) => {
            console.error("SSE Error:", e);
        };

        return () => {
            eventSource.close();
        };
    }, [formattedCameraId]);

    const cameraData = {
        id: cameraId,
        name: cameraId === 'CAM_001' ? 'Av. Larco / Av. Benavides' :
            cameraId === 'CAM_002' ? 'Av. Pardo / Av. Espinar' :
                cameraId === 'CAM_003' ? 'Av. Arequipa / Av. Angamos' : 'Ovalo Gutiérrez',
        status: cameraId === 'CAM_001' ? 'critical' : cameraId === 'CAM_002' ? 'moderate' : 'good',
        streamUrl: `http://localhost:8000/video/${formattedCameraId}?type=${viewMode}${getQualityParams(quality)}`,
        metrics: metrics
    };

    const [activeStreamUrl, setActiveStreamUrl] = React.useState('');

    React.useEffect(() => {
        // Force cleanup of MJPEG stream on unmount
        setActiveStreamUrl(cameraData.streamUrl);
        return () => {
            setActiveStreamUrl('');
        };
    }, [cameraData.streamUrl]);

    const getCongestionStyles = (level: string) => {
        switch (level.toLowerCase()) {
            case 'alto':
            case 'heavy':
                return { width: '100%', color: 'bg-red-500', text: 'text-red-400' };
            case 'moderado':
            case 'high':
                return { width: '66%', color: 'bg-amber-500', text: 'text-amber-400' };
            case 'bajo':
            case 'normal':
            default:
                return { width: '33%', color: 'bg-emerald-500', text: 'text-emerald-400' };
        }
    };

    const congestionStyle = getCongestionStyles(cameraData.metrics.congestionLevel);

    return (
        <div className="h-full flex flex-col gap-6 animate-fade-in">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <button
                        onClick={onBack}
                        className="p-2 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
                    >
                        <ArrowLeft className="w-6 h-6" />
                    </button>
                    <div>
                        <h2 className="text-2xl font-bold text-white flex items-center gap-3">
                            {cameraData.name}
                            <Badge status={cameraData.status} />
                        </h2>
                        <div className="flex items-center gap-2 text-slate-400 text-sm mt-1">
                            <Camera className="w-4 h-4" />
                            <span>ID: {cameraData.id}</span>
                            <span>•</span>
                            <span className="flex items-center gap-1 text-emerald-400">
                                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                En vivo
                            </span>
                        </div>
                    </div>
                </div>

                <div className="flex gap-4">
                    {/* Quality Selector */}
                    <div className="flex bg-slate-800 p-1 rounded-lg border border-slate-700">
                        {(['low', 'medium', 'high'] as const).map((q) => (
                            <button
                                key={q}
                                onClick={() => setQuality(q)}
                                className={`px-3 py-2 rounded-md text-xs font-medium uppercase transition-all ${quality === q
                                    ? 'bg-emerald-600 text-white shadow-lg'
                                    : 'text-slate-400 hover:text-white'
                                    }`}
                            >
                                {q === 'low' ? 'Baja' : q === 'medium' ? 'Media' : 'Alta'}
                            </button>
                        ))}
                    </div>

                    {/* View Mode Toggle */}
                    <div className="flex bg-slate-800 p-1 rounded-lg border border-slate-700">
                        <button
                            onClick={() => setViewMode('raw')}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${viewMode === 'raw'
                                ? 'bg-indigo-600 text-white shadow-lg'
                                : 'text-slate-400 hover:text-white'
                                }`}
                        >
                            Vista Original
                        </button>
                        <button
                            onClick={() => setViewMode('processed')}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${viewMode === 'processed'
                                ? 'bg-indigo-600 text-white shadow-lg'
                                : 'text-slate-400 hover:text-white'
                                }`}
                        >
                            Vista Procesada
                        </button>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Main Video Stream Area */}
                <div className="lg:col-span-2 space-y-6">
                    <Card className="p-0 overflow-hidden border-indigo-500/30 shadow-[0_0_30px_rgba(79,70,229,0.1)]">
                        <div className="relative aspect-video bg-slate-900">
                            {/* Live Badge */}
                            <div className="absolute top-4 left-4 z-10 flex items-center gap-2 bg-red-500/90 text-white px-3 py-1 rounded text-xs font-bold animate-pulse">
                                <span className="w-2 h-2 bg-white rounded-full"></span>
                                EN VIVO
                            </div>

                            {/* Overlay Info */}
                            <div className="absolute top-4 right-4 z-10 bg-black/50 backdrop-blur text-white px-3 py-1 rounded text-xs font-mono border border-white/10">
                                {new Date().toLocaleTimeString()}
                            </div>

                            {/* Stream Placeholder */}
                            {activeStreamUrl ? (
                                <img
                                    src={activeStreamUrl}
                                    alt="Camera Stream"
                                    className="w-full h-full object-cover opacity-80"
                                    onError={(e) => {
                                        console.error("Stream loading error");
                                        e.currentTarget.style.display = 'none';
                                    }}
                                />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center bg-slate-900 text-slate-500">
                                    <Activity className="animate-spin w-8 h-8" />
                                </div>
                            )}

                        </div>

                        <div className="p-4 bg-slate-900 border-t border-slate-800 flex justify-between items-center">
                            <div className="flex gap-4 text-sm text-slate-400">
                                <span>FPS: <span className="text-emerald-400 font-mono">{cameraData.metrics.fps}</span></span>
                                <span>Bitrate: <span className="text-emerald-400 font-mono">{cameraData.metrics.bitrate} Mbps</span></span>
                                <span>Latency: <span className="text-emerald-400 font-mono">{cameraData.metrics.latency}ms</span></span>
                            </div>
                            <div className="flex gap-2">
                                <button className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs rounded transition-colors">
                                    Analítica en Tiempo Real
                                </button>
                                <button className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded transition-colors">
                                    Histórico
                                </button>
                            </div>
                        </div>
                    </Card>

                    {/* AI Insights - REAL DATA */}
                    <Card className={`bg-gradient-to-r ${prediction?.alert ? 'from-red-900/30 to-slate-800/40 border-red-500/30' : 'from-indigo-900/20 to-slate-800/40 border-indigo-500/20'}`}>
                        <h3 className={`text-sm font-bold ${prediction?.alert ? 'text-red-400' : 'text-indigo-400'} mb-3 flex items-center gap-2`}>
                            <Zap size={16} /> Insights de IA (CerebroVial)
                            {prediction?.alert && <span className="text-xs bg-red-500 text-white px-2 py-0.5 rounded-full animate-pulse">ALERTA</span>}
                        </h3>
                        {prediction ? (
                            <div className="text-slate-300 text-sm leading-relaxed space-y-2">
                                <p>{prediction.message}</p>
                                <div className="grid grid-cols-3 gap-2 mt-2 text-center text-xs">
                                    <div className="bg-slate-800 p-2 rounded">
                                        <div className="text-slate-400">Ahora</div>
                                        <div className="font-bold text-white">{prediction.data.current_congestion_level}</div>
                                    </div>
                                    <div className="bg-slate-800 p-2 rounded relative overflow-hidden">
                                        <div className="text-slate-400">+15 min</div>
                                        <div className={`font-bold ${prediction.data.predicted_congestion_15min === 'Heavy' ? 'text-red-400' : 'text-white'}`}>
                                            {prediction.data.predicted_congestion_15min}
                                        </div>
                                    </div>
                                    <div className="bg-slate-800 p-2 rounded">
                                        <div className="text-slate-400">+30 min</div>
                                        <div className="font-bold text-white">{prediction.data.predicted_congestion_30min}</div>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <p className="text-slate-400 text-sm italic">Analizando patrones de tráfico para generar predicciones...</p>
                        )}
                    </Card>
                </div>

                {/* Metrics Sidebar */}
                <div className="space-y-4">
                    <Card>
                        <h3 className="font-bold text-white mb-4 text-sm">Métricas en Tiempo Real</h3>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="p-3 bg-slate-900/50 rounded border border-slate-800">
                                <div className="text-slate-400 text-xs mb-1 flex items-center gap-1"><Car size={12} /> Vehículos/h</div>
                                <div className="text-xl font-bold text-white">{cameraData.metrics.vehiclesPerHour}</div>
                            </div>
                            <div className="p-3 bg-slate-900/50 rounded border border-slate-800">
                                <div className="text-slate-400 text-xs mb-1 flex items-center gap-1"><Activity size={12} /> Vel. Promedio</div>
                                <div className="text-xl font-bold text-white">{cameraData.metrics.avgSpeed} <span className="text-xs font-normal text-slate-500">km/h</span></div>
                            </div>
                            <div className="p-3 bg-slate-900/50 rounded border border-slate-800">
                                <div className="text-slate-400 text-xs mb-1 flex items-center gap-1"><Users size={12} /> Peatones</div>
                                <div className="text-xl font-bold text-white">{cameraData.metrics.pedestrians}</div>
                            </div>
                            <div className="p-3 bg-slate-900/50 rounded border border-slate-800">
                                <div className="text-slate-400 text-xs mb-1 flex items-center gap-1"><AlertTriangle size={12} /> Incidentes</div>
                                <div className="text-xl font-bold text-amber-400">{cameraData.metrics.incidents}</div>
                            </div>
                        </div>
                    </Card>

                    <Card>
                        <h3 className="font-bold text-white mb-4 text-sm">Estado del Tráfico</h3>
                        <div className="space-y-4">
                            <div>
                                <div className="flex justify-between text-xs text-slate-400 mb-1">
                                    <span>Congestión</span>
                                    <span className={`${congestionStyle.text} font-bold`}>{cameraData.metrics.congestionLevel}</span>
                                </div>
                                <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                                    <div
                                        className={`${congestionStyle.color} h-full transition-all duration-500`}
                                        style={{ width: congestionStyle.width }}
                                    ></div>
                                </div>
                            </div>
                            <div>
                                <div className="flex justify-between text-xs text-slate-400 mb-1">
                                    <span>Densidad Vehicular</span>
                                    <span className="text-white font-bold">{cameraData.metrics.density}</span>
                                </div>
                                <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                                    <div
                                        className="bg-indigo-500 h-full transition-all duration-500"
                                        style={{ width: cameraData.metrics.density }}
                                    ></div>
                                </div>
                            </div>
                        </div>
                    </Card>

                    <Card className="bg-slate-800/30">
                        <h3 className="font-bold text-white mb-3 text-sm">Control de Dispositivo</h3>
                        <div className="space-y-2">
                            <button className="w-full py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-xs text-slate-300 transition-colors">
                                Reiniciar Nodo Edge
                            </button>
                            <button className="w-full py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-xs text-slate-300 transition-colors">
                                Calibrar Cámara
                            </button>
                            <button className="w-full py-2 bg-red-900/20 hover:bg-red-900/40 border border-red-900/50 rounded text-xs text-red-400 transition-colors">
                                Reportar Fallo
                            </button>
                        </div>
                    </Card>
                </div>
            </div>
        </div >
    );
};
