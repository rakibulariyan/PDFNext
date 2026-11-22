export function detectScannedDocument(textItemCount) {
  if (textItemCount === 0) {
    return {
      isScanned: true,
      textItemCount: 0,
      recommendation:
        "This document contains no extractable text and appears to be a scanned image. Direct text replacement is unavailable without Optical Character Recognition (OCR).",
    };
  }

  return {
    isScanned: false,
    textItemCount,
    recommendation: "Digital text elements detected. Document is eligible for content stream editing.",
  };
}

export function checkTextExpansion(params) {
  const {
    itemX,
    itemY,
    itemWidth,
    itemHeight,
    originalText,
    replacementText,
    fontSize,
    pageWidth,
    neighborItems = [],
    currentId,
  } = params;

  const charRatio = replacementText.length / Math.max(originalText.length, 1);
  const measuredWidth = Math.max(itemWidth, Math.round(itemWidth * charRatio));
  const isWider = measuredWidth > itemWidth;

  if (!isWider) {
    return {
      measuredWidth,
      originalWidth: itemWidth,
      expandedWidth: itemWidth,
      isWider: false,
      safeToExpand: true,
      hasCollision: false,
      originalFontSize: fontSize,
    };
  }

  const availableRightSpace = pageWidth - itemX - 20;
  if (measuredWidth > availableRightSpace) {
    return {
      measuredWidth,
      originalWidth: itemWidth,
      expandedWidth: Math.max(itemWidth, availableRightSpace),
      isWider: true,
      safeToExpand: false,
      hasCollision: true,
      collisionTarget: "boundary",
      warningMessage: "Your edited text is wider than the page boundary. Expand the text area or choose a smaller font size.",
      originalFontSize: fontSize,
    };
  }

  for (const neighbor of neighborItems) {
    if (neighbor.id === currentId) continue;
    const sameLine = Math.abs(neighbor.y - itemY) < Math.max(itemHeight, neighbor.height) * 0.75;
    const isToRight = neighbor.x > itemX;

    // Only consider distinct neighboring blocks that begin to the right of this item
    if (sameLine && isToRight && neighbor.x >= itemX + itemWidth) {
      const spaceToNeighbor = neighbor.x - itemX - 4;
      if (measuredWidth > spaceToNeighbor) {
        return {
          measuredWidth,
          originalWidth: itemWidth,
          expandedWidth: Math.max(itemWidth, spaceToNeighbor),
          isWider: true,
          safeToExpand: false,
          hasCollision: true,
          collisionTarget: "adjacent_text",
          warningMessage: "Your edited text is wider than the original area. Expand the text area or choose a smaller font size.",
          originalFontSize: fontSize,
        };
      }
    }
  }

  return {
    measuredWidth,
    originalWidth: itemWidth,
    expandedWidth: measuredWidth,
    isWider: true,
    safeToExpand: true,
    hasCollision: false,
    originalFontSize: fontSize,
  };
}

export function calculateTextOverflow(originalWidth, originalText, replacementText, fontSize, autoScale = true) {
  const charRatio = replacementText.length / Math.max(originalText.length, 1);
  const estimatedReplacementWidth = originalWidth * charRatio;

  if (estimatedReplacementWidth > originalWidth * 1.05) {
    const scaleFactor = originalWidth / estimatedReplacementWidth;
    const adjustedFontSize = autoScale
      ? Math.max(8, Math.round(fontSize * scaleFactor * 10) / 10)
      : fontSize;
    return {
      overflowDetected: true,
      scaleFactor,
      adjustedFontSize,
    };
  }

  return {
    overflowDetected: false,
    scaleFactor: 1.0,
    adjustedFontSize: fontSize,
  };
}
