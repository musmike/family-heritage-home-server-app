package com.musmike.familyheritage.media.dto;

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
public class BulkUnlinkMediaRequestDto {
    @Builder.Default
    private List<Long> mediaIds = new ArrayList<>();
    private Long graveId;
    private Long personId;
    private Long eventId;
    private Long collectionId;
    private Long targetCollectionId;
    @Builder.Default
    private List<Long> targetCollectionIds = new ArrayList<>();
}