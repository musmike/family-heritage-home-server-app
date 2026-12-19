package com.musmike.familyheritage.activity.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ActivityTypeOptionDto {
    private String code;
    private String label;
    private boolean adminOnly;
}