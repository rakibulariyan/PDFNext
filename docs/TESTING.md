# PDFFlow Testing Strategy

## Test layers
- Unit: business logic, quota calculation, state transitions, option validation.
- Integration: PostgreSQL repositories, Redis enqueue, worker execution, storage cleanup.
- API: authentication, authorization, validation and error responses.
- Frontend: component behavior, file selection, progress/error/success states.
- End-to-end: complete tool journeys.
- Security: upload abuse, ownership isolation, CSRF, rate limiting, webhook replay.
- Load: CPU/RAM/disk/queue behavior on production-equivalent 4 GB server.

## Required PDF fixtures
Maintain test fixtures for:
- Valid one-page PDF.
- Multi-page PDF.
- Large PDF near configured limit.
- Malformed/truncated PDF.
- Encrypted PDF.
- PDF with unusual page sizes/rotation.
- PDF with embedded images.
- PDF with annotations/forms.
- Image with huge pixel dimensions.
- Wrong extension with non-PDF content.

Never use real customer documents as test fixtures.

## MVP acceptance checklist
- [ ] Browser merge output opens in independent PDF reader.
- [ ] Split/extract outputs contain exact requested pages.
- [ ] Reorder/delete/rotate behavior is correct.
- [ ] Watermark placement and opacity are correct.
- [ ] Image-to-PDF orientation and page size are correct.
- [ ] Compression output remains valid; size reduction is not guaranteed for every file.
- [ ] Password protection is verified with an independent reader.
- [ ] Unlock requires valid password where applicable.
- [ ] Invalid uploads are rejected safely.
- [ ] Server worker timeout is enforced.
- [ ] Worker restart does not leave jobs permanently processing.
- [ ] A user/guest cannot access another identity's job.
- [ ] Expired files are removed.
- [ ] Duplicate payment webhooks do not duplicate entitlements.
- [ ] Subscription activation depends on verified provider state.
- [ ] Admin permissions are enforced server-side.
- [ ] Backup restore has been tested.

## Performance tests
Record:
- Input size and page count.
- Tool and processing mode.
- Processing duration.
- Peak RSS memory.
- CPU time.
- Output size.
- Queue wait time.
- Success/failure reason.

Do not publish performance claims until measured on representative devices and server hardware.

## Advanced PDF Text Editing Test Matrix (Planned V2)

*Note: These are planned test requirements for the V2 Advanced Text Editing Engine, not completed test results.*

### Target Document Matrix:
1. Standard Arial text PDF.
2. Bold and italic text PDF.
3. Diverse font sizes within single paragraph.
4. Colored text (RGB and CMYK).
5. Fully embedded fonts.
6. Subset fonts (e.g. `ABCDEE+FontName`).
7. Multi-column editorial layout PDF.
8. Rotated text blocks (90°, 270°).
9. Mixed text and image page layouts.
10. Scanned / image-only PDF (no text stream).
11. Encrypted / password-restricted PDF.
12. Unusual character encoding (custom ToUnicode CMap).
13. Longer replacement text (tests overflow detection and reflow limits).
14. Shorter replacement text (tests whitespace and trailing operator cleanup).
15. Multilingual documents (diacritics, Cyrillic, non-Latin scripts).

### Acceptance Criteria:
- Existing text can be selected interactively where supported.
- Original formatting metadata (family, size, weight, color, baseline, transform) is captured accurately.
- Original formatting is preserved wherever technically supported.
- Unsupported or subset-missing fonts trigger transparent user warnings.
- Text overflow beyond original bounding box is detected and flagged.
- Unrelated page content, graphics, and adjacent text remains unmodified.
- Generated PDF remains structurally valid (`qpdf --check` passes).
- Original content is genuinely excised or replaced in the content stream, not obscured with white rectangles.
- Zero false claims of perfect formatting preservation when font substitution occurs.

