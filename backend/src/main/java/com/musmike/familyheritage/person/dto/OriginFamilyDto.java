package com.musmike.familyheritage.person.dto;

import com.musmike.familyheritage.person.model.enums.FamilyChildRelationshipType;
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
public class OriginFamilyDto {
    private Long familyId;
    private RelatedPersonDto father;
    private FamilyChildRelationshipType fatherRelationshipType;
    private RelatedPersonDto mother;
    private FamilyChildRelationshipType motherRelationshipType;

    @Builder.Default
    private List<RelatedPersonDto> siblings = new ArrayList<>();
}