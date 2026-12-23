package com.musmike.familyheritage.media.dto;

import com.musmike.familyheritage.person.model.enums.PersonSex;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SaveMediaPersonLinkRequestDto {
    private Long personId;
    private String personText;
    private PersonSex personSex;
    // "DEPICTED", "RELATED", "AUTHOR"
    private String linkType;
    private Double faceX;
    private Double faceY;
    private Double faceWidth;
    private Double faceHeight;
}
