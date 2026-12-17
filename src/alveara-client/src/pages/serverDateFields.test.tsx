import { afterEach, describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { DiagnosisChips } from "./diagnosis/DiagnosisChips";
import type { Diagnosis, DiagnosisLink } from "../services/diagnosisApi";
import { setRenderDateFormat } from "../time/dateFormat";

// ALV-N028 G5 (U-095): a periodontal chart link's date comes from its own field (chartDate) and follows the practice date format; the server's ISO summary is only a fallback
const link = (over: Partial<DiagnosisLink> = {}): DiagnosisLink => ({ linkType: "PerioExam", targetId: "c1", summary: "Periodontal chart of 2026-09-04", linkedByName: "Dr. Okafor", linkedAtUtc: "2026-09-05T10:00:00Z", chartDate: "2026-09-04", ...over });
const diagnosis = (links: DiagnosisLink[]) => ({ id: "d1", label: "Periodontitis", links } as unknown as Diagnosis);
const shown = (links: DiagnosisLink[]) => { render(<DiagnosisChips diagnosis={diagnosis(links)} numbering="Universal" />); return screen.getByRole("list", { name: "Linked records" }); };

describe("a diagnosis link's chart date", () => {
  afterEach(() => act(() => setRenderDateFormat("MDY")));

  it("follows the practice date format", () => {
    act(() => setRenderDateFormat("DMY"));
    const list = shown([link()]);
    expect(list).toHaveTextContent("Periodontal chart of 04/09/2026");
    expect(list).not.toHaveTextContent("2026-09-04");
  });

  it("uses the default format when none is set", () => {
    expect(shown([link()])).toHaveTextContent("Periodontal chart of 09/04/2026");
  });

  it("shows the server's text as it came when no date field is sent (an older server), and never changes a finding link", () => {
    const list = shown([link({ chartDate: null }), link({ linkType: "Finding", targetId: "f1", summary: "Crown on tooth 16", chartDate: null })]);
    expect(list).toHaveTextContent("Periodontal chart of 2026-09-04");
    expect(list).toHaveTextContent("Crown on tooth 16");
  });
});
