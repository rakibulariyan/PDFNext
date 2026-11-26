import json
from pathlib import Path
from app.services.conversion_engines import pdf_to_word
from tests.corpus_generator import generate_test_corpus
from tests.visual_regression import evaluate_document_visual_fidelity


def test_visual_regression_10_document_corpus(tmp_path):
    corpus_dir = tmp_path / "corpus"
    work_dir = tmp_path / "rendered"
    work_dir.mkdir(parents=True, exist_ok=True)

    corpus = generate_test_corpus(corpus_dir)
    reports = []

    for name, pdf_path in corpus.items():
        docx_path = work_dir / f"{name}.docx"
        pdf_to_word(str(pdf_path), str(docx_path))

        rep = evaluate_document_visual_fidelity(
            name=name,
            orig_pdf_path=pdf_path,
            docx_path=docx_path,
            work_dir=work_dir,
        )
        reports.append(rep)

    summary = [
        {
            "doc": r.name,
            "renderer": r.renderer_used,
            "orig_pages": r.orig_pages,
            "docx_pages": r.docx_pages,
            "mean_ssim": round(r.mean_ssim, 4),
            "pixel_diff_pct": round(r.mean_pixel_diff_ratio * 100, 2),
            "x_disp_pt": round(r.mean_x_displacement_pt, 2),
            "y_disp_pt": round(r.mean_y_displacement_pt, 2),
            "text_recall": round(r.text_recall, 4),
            "images": f"{r.docx_images}/{r.orig_images}",
            "tables": f"{r.docx_tables}/{r.orig_tables}",
        }
        for r in reports
    ]
    print("\nVISUAL_REGRESSION_REPORT=" + json.dumps(summary, indent=2))

    for rep in reports:
        assert rep.docx_pages == rep.orig_pages, (
            f"{rep.name}: page count mismatch orig={rep.orig_pages} vs docx={rep.docx_pages}"
        )
        assert rep.mean_ssim >= 0.75, f"{rep.name}: low SSIM {rep.mean_ssim:.3f}"
        if rep.name != "scanned_document":
            assert rep.text_recall >= 0.90, f"{rep.name}: low text recall {rep.text_recall:.3f}"
        if rep.orig_images > 0:
            assert rep.docx_images >= 1, f"{rep.name}: missing embedded images"
