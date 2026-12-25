import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import {
  LineChart,
  BarChart,
  ScatterChart,
  RadarChart,
  HeatmapChart,
  PieChart,
} from "echarts/charts";
import type {
  LineSeriesOption,
  BarSeriesOption,
  ScatterSeriesOption,
  RadarSeriesOption,
  HeatmapSeriesOption,
  PieSeriesOption,
} from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
  MarkAreaComponent,
  MarkPointComponent,
  VisualMapComponent,
  CalendarComponent,
  RadarComponent,
} from "echarts/components";
import type {
  GridComponentOption,
  TooltipComponentOption,
  LegendComponentOption,
  MarkLineComponentOption,
  MarkAreaComponentOption,
  MarkPointComponentOption,
  VisualMapComponentOption,
  CalendarComponentOption,
  RadarComponentOption,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { ComposeOption, ECElementEvent } from "echarts/core";

echarts.use([
  LineChart,
  BarChart,
  ScatterChart,
  RadarChart,
  HeatmapChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
  MarkAreaComponent,
  MarkPointComponent,
  VisualMapComponent,
  CalendarComponent,
  RadarComponent,
  CanvasRenderer,
]);

export type CaromChartOption = ComposeOption<
  | LineSeriesOption
  | BarSeriesOption
  | ScatterSeriesOption
  | RadarSeriesOption
  | HeatmapSeriesOption
  | PieSeriesOption
  | GridComponentOption
  | TooltipComponentOption
  | LegendComponentOption
  | MarkLineComponentOption
  | MarkAreaComponentOption
  | MarkPointComponentOption
  | VisualMapComponentOption
  | CalendarComponentOption
  | RadarComponentOption
>;

interface EChartProps {
  option: CaromChartOption;
  className?: string;
  onChartClick?: (params: ECElementEvent) => void;
}

export function EChart({
  option,
  className = "h-52 w-full",
  onChartClick,
}: EChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const clickHandlerRef = useRef(onChartClick);
  clickHandlerRef.current = onChartClick;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const instance = echarts.init(el, undefined, { renderer: "canvas" });
    chartRef.current = instance;

    instance.on("click", (params) => {
      clickHandlerRef.current?.(params as ECElementEvent);
    });

    const observer = new ResizeObserver(() => {
      instance.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      instance.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.setOption(option, { notMerge: true });
  }, [option]);

  return <div ref={containerRef} className={className} />;
}
