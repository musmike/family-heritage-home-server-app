package com.musmike.familyheritage.media.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class DetectedFaceDto {
    private double x;
    private double y;
    private double width;
    private double height;
}
