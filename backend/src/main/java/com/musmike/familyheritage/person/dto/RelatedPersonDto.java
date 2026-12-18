package com.musmike.familyheritage.person.dto;

import com.musmike.familyheritage.person.model.enums.LifeState;
import com.musmike.familyheritage.person.model.enums.PersonSex;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RelatedPersonDto {
    private Long id;
    private String givenName;
    private String surname;
    private PersonSex sex;
    private LifeState lifeState;
    private Integer birthYear;
    private Integer deathYear;
    private boolean archived;
    private boolean privateRecord;
    private Long avatarMediaId;
    private String avatarMediaType;
    private Integer avatarCropX;
    private Integer avatarCropY;
    private Double avatarCropZoom;
}