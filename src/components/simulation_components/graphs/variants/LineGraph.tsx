import { useMemo, useRef } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import { registerGraph } from '../registry';
import type { DataPoint, LineGraphConfig, GraphRenderProps } from '../types';
import { visibleLineColors } from '../../../../lib/graphLineColor';

function LineGraph({ config, data, compact = false, maxDuration }: GraphRenderProps<LineGraphConfig>) {
  const { title, yAxisRange, yAxisLabel, lines } = config;

  // Keep the furthest-extent history we've seen. Scrubbing back leaves the
  // already-drawn line in place; scrubbing forward past the previous max
  // extends it. An empty `data` (reset / new sim) clears the history.
  const extendedDataRef = useRef<DataPoint[]>([]);

  const { displayData, currentTime, isReplaying } = useMemo(() => {
    if (data.length === 0) {
      extendedDataRef.current = [];
      return { displayData: [] as DataPoint[], currentTime: 0, isReplaying: false };
    }
    const currT = data[data.length - 1].time;
    const stored = extendedDataRef.current;
    const storedMaxT = stored.length > 0 ? stored[stored.length - 1].time : -Infinity;
    if (currT >= storedMaxT) {
      extendedDataRef.current = data;
    }
    const out = extendedDataRef.current;
    const outMaxT = out.length > 0 ? out[out.length - 1].time : 0;
    return { displayData: out, currentTime: currT, isReplaying: currT < outMaxT };
  }, [data]);

  // Calculate actual y-axis domain (extend beyond initial range if needed)
  const yDomain = useMemo(() => {
    if (displayData.length === 0) {
      return [yAxisRange.min, yAxisRange.max];
    }

    let minValue = yAxisRange.min;
    let maxValue = yAxisRange.max;

    displayData.forEach((point) => {
      lines.forEach((line) => {
        // Missing keys yield undefined, guarded below.
        const value = (point as Record<string, number | undefined>)[line.label];
        if (value !== undefined) {
          if (value < minValue) minValue = value;
          if (value > maxValue) maxValue = value;
        }
      });
    });

    // Add some padding if we extended
    if (minValue < yAxisRange.min || maxValue > yAxisRange.max) {
      const padding = (maxValue - minValue) * 0.1;
      return [minValue - padding, maxValue + padding];
    }

    return [yAxisRange.min, yAxisRange.max];
  }, [displayData, yAxisRange, lines]);

  const xDomain = useMemo(() => [0, maxDuration], [maxDuration]);

  // Display only: a line authored in white (or another colour too faint for
  // the white card) is drawn in a visible one. The config keeps what was
  // written. The legend and tooltip take their colour from the same stroke.
  const strokes = useMemo(() => visibleLineColors(lines.map((l) => l.color)), [lines]);

  return (
    <div className={`bg-white rounded-lg shadow-md ${compact ? 'p-2' : 'p-3'}`}>
      {title && <h3 className={`m-0 text-gray-800 font-semibold text-center ${compact ? 'mb-2 text-sm' : 'mb-4 text-base'}`}>{title}</h3>}
      <ResponsiveContainer width="100%" height={compact ? 250 : 400}>
        <LineChart data={displayData} margin={{ top: 5, right: 20, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis
            dataKey="time"
            domain={xDomain}
            type="number"
            height={44}
            label={{ value: 'Time (s)', position: 'insideBottom', offset: 4 }}
            tickFormatter={(value: number) => value.toFixed(1)}
          />
          <YAxis
            domain={yDomain}
            label={{ value: yAxisLabel || 'Value', angle: -90, position: 'insideLeft', style: { textAnchor: 'middle' } }}
            tickFormatter={(value: number) => value.toFixed(1)}
          />
          <Tooltip
            formatter={(value: number) => (typeof value === 'number' ? value.toFixed(2) : value)}
            labelFormatter={(label: number) => `Time: ${label.toFixed(2)}s`}
            contentStyle={{ paddingTop: '10px' }}
          />
          <Legend />
          {lines.map((line, index) => (
            <Line
              key={index}
              type="monotone"
              dataKey={line.label}
              stroke={strokes[index]}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          ))}
          {isReplaying && (
            <ReferenceLine
              x={currentTime}
              stroke="#666"
              strokeWidth={1.5}
              strokeDasharray="4 4"
              ifOverflow="extendDomain"
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

registerGraph('line', LineGraph);

export default LineGraph;


