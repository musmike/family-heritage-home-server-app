package com.musmike.familyheritage.person.model;

import com.musmike.familyheritage.event.model.Event;
import com.musmike.familyheritage.media.model.MediaItem;
import com.musmike.familyheritage.person.model.enums.LifeState;
import com.musmike.familyheritage.person.model.enums.PersonSex;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "people")
@Getter
@Setter
@NoArgsConstructor
public class Person {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String cachedGivenName;
    private String cachedSurname;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private PersonSex sex;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private LifeState lifeState = LifeState.UNKNOWN;

    @Column(name = "is_archived", nullable = false)
    private Boolean isArchived = false;

    @Column(name = "is_default_proband", nullable = false)
    private Boolean isDefaultProband = false;

    @Column(name = "biography_content", columnDefinition = "TEXT")
    private String biographyContent;

    @OneToOne(mappedBy = "person", cascade = CascadeType.ALL, orphanRemoval = true)
    private PersonGedcomData gedcomData;

    @OneToMany(mappedBy = "person", cascade = CascadeType.ALL, orphanRemoval = true)
    private Set<PersonExternalId> externalIds = new HashSet<>();

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "avatar_media_id")
    private MediaItem avatarMedia;

    @Column(name = "avatar_crop_x", nullable = false)
    private Integer avatarCropX = 50;

    @Column(name = "avatar_crop_y", nullable = false)
    private Integer avatarCropY = 50;

    @Column(name = "avatar_crop_zoom", nullable = false)
    private Double avatarCropZoom = 1.0;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "birth_event_id")
    private Event birthEvent;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "death_event_id")
    private Event deathEvent;

    public void addExternalId(String uidValue, String sourceSystem) {
        if (uidValue == null || uidValue.isBlank()) {
            return;
        }
        String normalizedSource = (sourceSystem == null || sourceSystem.isBlank())
                ? "UNKNOWN"
                : sourceSystem.trim();
        boolean alreadyExists = externalIds.stream()
                .anyMatch(ext -> uidValue.equals(ext.getUidValue())
                        && normalizedSource.equalsIgnoreCase(ext.getSourceSystem()));
        if (!alreadyExists) {
            externalIds.add(new PersonExternalId(this, uidValue, normalizedSource));
        }
    }
}