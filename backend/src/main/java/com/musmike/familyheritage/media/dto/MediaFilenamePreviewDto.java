package com.musmike.familyheritage.media.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MediaFilenamePreviewDto {
    private String directoryPath;
    private String suggestedFileName;
    private String fullRelativePath;
}