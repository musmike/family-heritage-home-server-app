package com.musmike.familyheritage.gedcom.dto;

import com.musmike.familyheritage.gedcom.model.enums.AbsentPersonAction;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AbsentPersonDecisionDto {
    private Long personId;
    private AbsentPersonAction action;
}