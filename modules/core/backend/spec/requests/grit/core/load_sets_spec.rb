# frozen_string_literal: true

# Copyright 2025 grit42 A/S. <https://grit42.com/>
#
# This file is part of @grit42/core.
#
# @grit42/core is free software: you can redistribute it and/or modify it
# under the terms of the GNU General Public License as published by the Free
# Software Foundation, either version 3 of the License, or  any later version.
#
# @grit42/core is distributed in the hope that it will be useful, but
# WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY
# or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
# more details.
#
# You should have received a copy of the GNU General Public License along with
# @grit42/core. If not, see <https://www.gnu.org/licenses/>.


require "swagger_helper"

RSpec.describe "Load Sets API", type: :request do
  let(:admin) { create(:grit_core_user, :admin, :with_administrator_role) }
  let(:origin) { create(:grit_core_origin) }
  let(:load_set) { create(:grit_core_load_set, :with_mapping_block, origin_id: origin.id) }

  # The EntityLoader and LoadSet model require LoadSetStatus records to
  # exist. Minitest had these via fixtures; factory_bot needs them seeded.
  before(:each) do
    %w[Created Initializing Mapping Mapped Validating Validated
       Invalidated Succeeded Errored].each do |status_name|
      Grit::Core::LoadSetStatus.find_or_create_by!(name: status_name) do |s|
        s.description = status_name
      end
    end
    login_as(admin)
  end

  path "/api/grit/core/load_sets" do
    get "Lists all load sets" do
      tags "Core - Load Sets"
      produces "application/json"
      security [ { bearer_auth: [] } ]
      parameter name: :entity, in: :query, type: :string

      response "200", "load sets listed" do
        let(:entity) { "Grit::TestEntity" }
        run_test!
      end
    end

    post "Creates a load set with load set blocks" do
      tags "Core - Load Sets"
      consumes "multipart/form-data"
      produces "application/json"
      security [ { bearer_auth: [] } ]

      # Block fields are flattened using Rails' bracketed-name convention
      # (load_set_blocks[<index>][<field>]) so Swagger UI can render a file
      # picker for the binary `data` field — nested binary properties are
      # not supported by Swagger UI's multipart rendering.
      parameter name: :load_set_params, in: :body, schema: {
        type: :object,
        required: [
          "name", "entity", "origin_id",
          "load_set_blocks[0][name]", "load_set_blocks[0][data]"
        ],
        properties: {
          name: { type: :string, description: "Load set name" },
          entity: { type: :string, description: "Fully-qualified entity class (e.g. Grit::TestEntity)" },
          origin_id: { type: :integer, description: "Origin record id" },
          "load_set_blocks[0][name]": { type: :string, description: "Block name" },
          "load_set_blocks[0][separator]": { type: :string, description: "CSV separator (e.g. \",\")" },
          "load_set_blocks[0][data]": { type: :string, format: :binary, description: "CSV file contents" }
        }
      }

      # rswag submit_request does not handle multipart file uploads well,
      # so we test load set creation with explicit POST calls below.
      response "201", "load set created" do
        it "creates a load set and block", rswag: false do
          load_set_params = {
            name: "test-entity-new",
            entity: "Grit::TestEntity",
            origin_id: origin.id,
            load_set_blocks: {
              "0" => {
                name: "test-block",
                separator: ",",
                data: Rack::Test::UploadedFile.new(
                  File.join(FILE_FIXTURE_PATH, "test_entity.csv"), "text/csv"
                )
              }
            }
          }

          expect {
            post "/api/grit/core/load_sets", params: load_set_params
          }.to change(Grit::Core::LoadSet, :count).by(1)
            .and change(Grit::Core::LoadSetBlock, :count).by(1)

          expect(response).to have_http_status(:created)
        end
      end
    end
  end

  path "/api/grit/core/load_sets/{id}" do
    parameter name: :id, in: :path, type: :integer

    get "Shows a load set" do
      tags "Core - Load Sets"
      produces "application/json"
      security [ { bearer_auth: [] } ]

      response "200", "load set found" do
        let(:id) { load_set.id }

        run_test! do
          data = JSON.parse(response.body)["data"]
          expect(data["name"]).to eq(load_set.name)
          expect(data.keys).to include("load_set_blocks")
        end
      end
    end
  end


  path "/api/grit/core/load_sets/{id}/cancel" do
    parameter name: :id, in: :path, type: :integer

    post "Cancel a load set" do
      tags "Core - Load Sets"
      produces "application/json"
      security [ { bearer_auth: [] } ]

      response "200", "load set canceled" do
        let(:id) do
          # Create a load set via the API so we can delete it.
          # Need to ensure origin and "Created" status exist first.
          origin
          Grit::Core::LoadSetStatus.find_or_create_by!(name: "Created") { |s| s.description = "Created" }
          post "/api/grit/core/load_sets", params: {
            name: "test-entity-to-delete",
            entity: "Grit::TestEntity",
            origin_id: origin.id,
            load_set_blocks: {
              "0" => {
                name: "test-block",
                separator: ",",
                data: Rack::Test::UploadedFile.new(
                  File.join(FILE_FIXTURE_PATH, "test_entity.csv"), "text/csv"
                )
              }
            }
          }
          Grit::Core::LoadSet.find_by!(name: "test-entity-to-delete").id
        end

        run_test!
      end
    end
  end

  path "/api/grit/core/load_sets/{id}/initialize_blocks" do
    parameter name: :id, in: :path, type: :integer

    post "Initializes blocks for a load set" do
      tags "Core - Load Sets"
      produces "application/json"
      security [ { bearer_auth: [] } ]

      response "200", "blocks initialized" do
        let(:id) { load_set.id }

        around(:each) do |example|
          original_base  = ActiveJob::Base.queue_adapter
          original_class = Grit::Core::InitializeLoadSetBlockJob.queue_adapter
          ActiveJob::Base.queue_adapter = :test
          Grit::Core::InitializeLoadSetBlockJob.queue_adapter = ActiveJob::Base.queue_adapter
          example.run
          Grit::Core::InitializeLoadSetBlockJob.queue_adapter = original_class
          ActiveJob::Base.queue_adapter = original_base
        end

        it "enqueues an initialization job for each block", rswag: false do
          expect {
            post "/api/grit/core/load_sets/#{load_set.id}/initialize_blocks", as: :json
          }.to have_enqueued_job(Grit::Core::InitializeLoadSetBlockJob)
            .exactly(load_set.load_set_blocks.count).times

          expect(response).to have_http_status(:success)
          expect(JSON.parse(response.body)["success"]).to be true
        end
      end

      response "404", "load set not found" do
        let(:id) { 0 }
        run_test!
      end
    end
  end

  describe "entity allow-list" do
    it "returns 400 on index when entity is not a GritEntityRecord class" do
      get "/api/grit/core/load_sets", params: { entity: "Kernel" }
      expect(response).to have_http_status(:bad_request)
      expect(JSON.parse(response.body)["errors"]).to eq("Unknown entity")
    end

    it "returns 400 on create when entity is not a GritEntityRecord class" do
      post "/api/grit/core/load_sets", params: {
        name: "evil",
        entity: "Kernel",
        origin_id: origin.id,
        load_set_blocks: { "0" => { name: "b", separator: ",",
          data: Rack::Test::UploadedFile.new(
            File.join(FILE_FIXTURE_PATH, "test_entity.csv"), "text/csv") } }
      }
      expect(response).to have_http_status(:bad_request)
    end
  end

  describe "unexpected errors on create" do
    let(:create_params) do
      {
        name: "boom",
        entity: "Grit::TestEntity",
        origin_id: origin.id,
        load_set_blocks: { "0" => { name: "b", separator: ",",
          data: Rack::Test::UploadedFile.new(
            File.join(FILE_FIXTURE_PATH, "test_entity.csv"), "text/csv") } }
      }
    end

    it "returns a JSON error naming the exception and request id, and rolls back" do
      allow(Grit::Core::EntityLoader).to receive(:create_blocks).and_raise(ActiveRecord::NotNullViolation, "null value in column")

      expect {
        post "/api/grit/core/load_sets", params: create_params
      }.not_to change(Grit::Core::LoadSet, :count)

      expect(response).to have_http_status(:internal_server_error)
      body = JSON.parse(response.body)
      expect(body["success"]).to be(false)
      expect(body["errors"]).to include("ActiveRecord::NotNullViolation", "null value in column", "Request ID:")
    end

    it "returns a JSON error when an after_commit callback fails" do
      allow_any_instance_of(ActiveStorage::Attached::Changes::CreateOne).to receive(:upload).and_raise(Errno::EACCES, "storage")

      post "/api/grit/core/load_sets", params: create_params

      expect(response).to have_http_status(:internal_server_error)
      expect(JSON.parse(response.body)["errors"]).to include("Errno::EACCES")
    end
  end

  describe "permission checks on an existing load set" do
    let(:manager) { create(:grit_core_user, :with_manage_role) }

    it "uses the load set's own entity, not the entity parameter" do
      test_entity_load_set = create(:grit_core_load_set, :with_succeeded_block, origin_id: origin.id)
      login_as(manager)
      expect {
        post "/api/grit/core/load_sets/#{test_entity_load_set.id}/cancel", params: { entity: "Grit::Core::VocabularyItem" }, as: :json
      }.not_to change(Grit::Core::LoadSet, :count)
      expect(response).to have_http_status(:forbidden)
    end

    it "does not change the entity of an existing load set" do
      login_as(admin)
      patch "/api/grit/core/load_sets/#{load_set.id}", params: { name: "renamed", entity: "Grit::Core::VocabularyItem" }, as: :json
      expect(response).to have_http_status(:ok)
      load_set.reload
      expect(load_set.name).to eq("renamed")
      expect(load_set.entity).to eq("Grit::TestEntity")
    end
  end

  describe "succeeded load set" do
    let!(:succeeded_load_set) { create(:grit_core_load_set, :with_succeeded_block, origin_id: origin.id) }

    it "should not destroy load set" do
      expect {
        delete "/api/grit/core/load_sets/#{succeeded_load_set.id}", as: :json
      }.not_to change(Grit::Core::LoadSet, :count)

      expect(response).to have_http_status(:forbidden)
      expect(JSON.parse(response.body)["errors"]).to include("must be cancelled")
    end

    it "should cancel load set" do
      # Create actual loaded records for the rollback to work
      succeeded_load_set.load_set_blocks.each do |lsb|
        2.times do
          entity = Grit::TestEntity.create!(name: "rollback-test-#{SecureRandom.hex(4)}")
          Grit::Core::LoadSetBlockLoadedRecord.create!(
            load_set_block_id: lsb.id,
            record_id: entity.id,
            table: "test_entities"
          )
        end
      end

      expect {
        post "/api/grit/core/load_sets/#{succeeded_load_set.id}/cancel", as: :json
      }.to change(Grit::TestEntity, :count).by(-2)
       .and change(Grit::Core::LoadSet, :count).by(-1)

      expect(response).to have_http_status(:success)
    end
  end
end
