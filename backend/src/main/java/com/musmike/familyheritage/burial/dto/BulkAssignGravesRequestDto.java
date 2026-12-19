package com.musmike.familyheritage.burial.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BulkAssignGravesRequestDto {
    @Builder.Default
    private List<Long> graveIds = new ArrayList<>();
}
