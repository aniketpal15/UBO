"use client";

import React, { useEffect, useRef } from "react";
import cytoscape from "cytoscape";
import { useTheme } from "next-themes";
import { GraphEdge, GraphNode } from "@/lib/api";

export function OwnershipGraph({
  nodes,
  edges,
  targetEntityId,
  onSelectNode,
}: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  targetEntityId: string;
  onSelectNode?: (node: GraphNode | null) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (!containerRef.current) return;
    const isDark = resolvedTheme === "dark";

    const elements: cytoscape.ElementDefinition[] = [
      ...nodes.map((n) => ({
        data: {
          id: n.id,
          label: n.jurisdiction_code
            ? `${n.label} (${n.jurisdiction_code})`
            : n.label,
          nodeType: n.node_type,
          isTarget: n.id === targetEntityId ? "yes" : "no",
        },
      })),
      ...edges.map((e, idx) => ({
        data: {
          id: `e-${idx}-${e.source_id}-${e.target_id}`,
          source: e.source_id,
          target: e.target_id,
          label: `${e.edge_type.replace("OWNS_", "")} ${e.weight_pct}%`,
        },
      })),
    ];

    const cy = cytoscape({
      container: containerRef.current,
      elements,
      layout: {
        name: "breadthfirst",
        directed: true,
        padding: 36,
        spacingFactor: 1.35,
      },
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            "font-size": "11px",
            "font-family": "Inter, system-ui, sans-serif",
            color: isDark ? "#F8FAFC" : "#0F172A",
            "text-valign": "bottom",
            "text-margin-y": 6,
            "text-wrap": "wrap",
            "text-max-width": "140px",
            width: 36,
            height: 36,
            shape: "round-rectangle",
            "background-color": isDark ? "#1E293B" : "#FFFFFF",
            "border-width": 2,
            "border-color": isDark ? "#14B8A6" : "#0F766E",
          },
        },
        {
          selector: 'node[nodeType = "NATURAL_PERSON"]',
          style: {
            shape: "ellipse",
            "background-color": isDark ? "#312E81" : "#EEF2FF",
            "border-color": isDark ? "#818CF8" : "#4F46E5",
          },
        },
        {
          selector: 'node[isTarget = "yes"]',
          style: {
            width: 44,
            height: 44,
            "border-width": 3,
            "background-color": isDark ? "#134E4A" : "#CCFBF1",
          },
        },
        {
          selector: "edge",
          style: {
            width: 2,
            "line-color": isDark ? "#475569" : "#94A3B8",
            "target-arrow-color": isDark ? "#14B8A6" : "#0F766E",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            label: "data(label)",
            "font-size": "10px",
            color: isDark ? "#94A3B8" : "#475569",
            "text-background-color": isDark ? "#0B0F19" : "#F8FAFC",
            "text-background-opacity": 0.9,
            "text-background-padding": "2px",
          },
        },
      ],
    });

    cy.on("tap", "node", (evt) => {
      const id = evt.target.id();
      const found = nodes.find((n) => n.id === id) ?? null;
      onSelectNode?.(found);
    });

    cy.on("tap", (evt) => {
      if (evt.target === cy) onSelectNode?.(null);
    });

    return () => {
      cy.destroy();
    };
  }, [nodes, edges, targetEntityId, resolvedTheme, onSelectNode]);

  return (
    <div
      ref={containerRef}
      className="h-[440px] w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)]"
      aria-label="Ownership and control graph canvas"
    />
  );
}
