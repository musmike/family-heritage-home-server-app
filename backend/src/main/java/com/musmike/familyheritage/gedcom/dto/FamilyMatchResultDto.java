package com.musmike.familyheritage.gedcom.dto;

import com.musmike.familyheritage.gedcom.model.enums.DecisionAction;
import com.musmike.familyheritage.gedcom.model.enums.MatchClassification;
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
public class FamilyMatchResultDto {
    private ParsedGedcomFamilyDto gedcomFamily;
    private MatchClassification classification;
    private DecisionAction selectedAction;
    private Long selectedTargetFamilyId;

    @Builder.Default
    private List<FamilyMatchCandidateDto> candidates = new ArrayList<>();
}